// Values follow the Figma "Harness Quotas" page (Kiro Crew Design System): the table
// is the host's ui/table.tsx (th text-[12px] uppercase, td px-2.5 py-2 text-sm,
// border-b), the window rows are pages/overview/PlanLimitsCard.tsx, and the chart is
// Usage Lens's StackedBars with the host chart's 10px axis. Colours are host CSS
// variables only.
export const CSS = `
.hu-root { display:flex; flex-direction:column; flex:1; min-height:0; overflow-y:auto; }
.hu-body { display:flex; flex-direction:column; gap:16px; padding:0 24px 24px; }
.hu-stats { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:16px; }
@media (max-width: 720px) { .hu-stats { grid-template-columns:minmax(0, 1fr); } }
.hu-table { margin:0 !important; }
.hu-cols { display:grid; grid-template-columns:minmax(0, 1fr) 128px 192px 112px 128px 96px; }
@media (max-width: 900px) { .hu-cols { grid-template-columns:minmax(0, 1fr) 0 160px 96px 112px 80px; } .hu-cols > :nth-child(2) { display:none; } }
.hu-head { border-bottom:1px solid var(--border); }
.hu-head > span { padding:8px 10px; color:var(--muted); font-size:12px; line-height:16px; text-transform:uppercase; letter-spacing:.04em; font-weight:500; }
.hu-row { border-bottom:1px solid var(--border); }
.hu-row:last-child { border-bottom:0; }
.hu-summary { width:100%; padding:0; border:0; background:none; font:inherit; color:inherit; text-align:left; cursor:pointer; }
.hu-summary:focus-visible { outline:2px solid var(--ring); outline-offset:-2px; border-radius:var(--radius-sm, 6px); }
.hu-cell { display:flex; align-items:center; gap:6px; min-width:0; padding:8px 10px; font-size:14px; line-height:20px; color:var(--text); }
.hu-name-cell { gap:8px; }
.hu-name { font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.hu-chevron { color:var(--muted); flex-shrink:0; transition:transform .15s; }
.hu-chevron.is-open { transform:rotate(90deg); }
@media (prefers-reduced-motion: reduce) { .hu-chevron { transition:none; } }
.hu-title-mark { display:inline-flex; color:var(--muted); flex-shrink:0; }
.hu-mark { display:inline-block; flex-shrink:0; background-color:currentColor; -webkit-mask-size:contain; mask-size:contain; -webkit-mask-repeat:no-repeat; mask-repeat:no-repeat; -webkit-mask-position:center; mask-position:center; }
.hu-num { font-family:var(--mono); font-size:13px; font-variant-numeric:tabular-nums; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.hu-quota { align-items:baseline; }
.hu-quota-value { font-family:var(--mono); font-size:12px; font-variant-numeric:tabular-nums; white-space:nowrap; }
.hu-quiet { font-size:12px; color:var(--muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.hu-danger { font-size:12px; color:var(--danger-text, var(--danger)); white-space:nowrap; }
.hu-skel { height:16px; width:48px; border-radius:4px; }
.hu-skel-wide { height:16px; width:112px; border-radius:4px; }
.hu-tone-muted { color:var(--muted); }
.hu-tone-warn { color:var(--warn); }
.hu-tone-danger { color:var(--danger); }
.hu-detail { display:flex; flex-direction:column; gap:16px; padding:0 10px 16px 32px; }
.hu-detail-windows { display:flex; flex-wrap:wrap; gap:8px 24px; }
.hu-window { display:flex; flex-direction:column; gap:4px; width:320px; max-width:100%; font-size:12px; line-height:20px; }
.hu-window-head { display:flex; align-items:baseline; justify-content:space-between; gap:12px; }
.hu-window-label { color:var(--muted); }
.hu-window-value { font-family:var(--mono); font-variant-numeric:tabular-nums; }
.hu-reset { font-size:11px; line-height:16px; color:var(--muted); }
.hu-message { font-size:12px; line-height:20px; color:var(--muted); margin:0; }
.hu-chart-title { font-size:13px; line-height:20px; font-weight:500; color:var(--text); }
.hu-chart { display:flex; flex-direction:column; gap:8px; }
.hu-chart-body { display:flex; gap:8px; }
.hu-yaxis { width:40px; height:160px; flex-shrink:0; display:flex; flex-direction:column; justify-content:space-between; align-items:flex-end; font-size:10px; line-height:16px; color:var(--muted); font-variant-numeric:tabular-nums; }
.hu-plot { position:relative; flex:1; min-width:0; height:160px; display:flex; align-items:flex-end; justify-content:space-between; gap:2px; }
.hu-plot.is-few { gap:12px; }
.hu-gridlines { position:absolute; inset:0; display:flex; flex-direction:column; justify-content:space-between; pointer-events:none; }
.hu-gridlines > span { height:1px; background:var(--border); }
.hu-bar { position:relative; flex:1; max-width:32px; height:100%; display:flex; flex-direction:column; justify-content:flex-end; }
.hu-bar:hover { opacity:.82; }
.hu-xlabels { display:flex; justify-content:space-between; padding-left:48px; font-size:10px; line-height:16px; color:var(--muted); }
.hu-legend { display:flex; flex-wrap:wrap; gap:4px 16px; padding-left:48px; font-size:12px; line-height:20px; }
.hu-legend > span { display:inline-flex; align-items:center; gap:6px; min-width:0; }
.hu-swatch { width:12px; height:12px; border-radius:2px; flex-shrink:0; }
.hu-legend-name { color:var(--text); max-width:40ch; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.hu-legend-value { color:var(--muted); font-variant-numeric:tabular-nums; }
.hu-center { flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; padding:48px 0; }
`
