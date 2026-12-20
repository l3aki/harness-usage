// Values follow the Figma "Usage app" page (Kiro Crew Design System), which copies them
// from the host: Card/CardTitle/StatCard (components/ui.tsx), the window rows of
// pages/overview/PlanLimitsCard.tsx, Row of pages/overview/UsageTab.tsx and the bars of
// pages/overview/TokenDailyChart.tsx. Colours are the host's CSS variables only.
export const CSS = `
.hu-root { display:flex; flex-direction:column; flex:1; min-height:0; overflow-y:auto; }
.hu-body { display:flex; flex-direction:column; gap:16px; padding:0 24px 24px; }
.hu-stats { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:16px; }
.hu-grid { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:16px; align-items:start; }
@media (max-width: 1100px) { .hu-grid { grid-template-columns:repeat(2, minmax(0, 1fr)); } }
@media (max-width: 720px) { .hu-grid, .hu-stats { grid-template-columns:minmax(0, 1fr); } }
.hu-card { margin:0 !important; cursor:pointer; }
.hu-card:hover { border-color:var(--border-strong); }
.hu-card:focus-visible { outline:2px solid var(--ring); outline-offset:2px; }
.hu-card-body { display:flex; flex-direction:column; gap:14px; }
.hu-title-mark { display:inline-flex; color:var(--muted); }
.hu-mark { display:inline-block; flex-shrink:0; background-color:currentColor; -webkit-mask-size:contain; mask-size:contain; -webkit-mask-repeat:no-repeat; mask-repeat:no-repeat; -webkit-mask-position:center; mask-position:center; }
.hu-windows { display:flex; flex-direction:column; gap:8px; font-size:12px; line-height:20px; }
.hu-window { display:flex; flex-direction:column; gap:4px; }
.hu-window-head { display:flex; align-items:baseline; justify-content:space-between; gap:12px; }
.hu-window-label { color:var(--muted); }
.hu-window-value { font-family:var(--mono); font-variant-numeric:tabular-nums; }
.hu-tone-muted { color:var(--muted); }
.hu-tone-warn { color:var(--warn); }
.hu-tone-danger { color:var(--danger); }
.hu-reset { font-size:11px; line-height:16px; color:var(--muted); }
.hu-message { font-size:12px; line-height:20px; color:var(--muted); margin:0; }
.hu-rows { display:flex; flex-direction:column; }
.hu-row { display:flex; justify-content:space-between; align-items:center; gap:12px; padding:8px 0; border-bottom:1px solid var(--border); font-size:14px; line-height:20px; }
.hu-row-label { color:var(--muted); }
.hu-row-value { color:var(--text); font-family:var(--mono); font-size:13px; font-variant-numeric:tabular-nums; }
.hu-top { display:flex; gap:16px; align-items:flex-start; }
.hu-top > .hu-chart { flex:1; min-width:0; margin:0 !important; }
.hu-top > .hu-side { width:384px; flex-shrink:0; }
@media (max-width: 1000px) { .hu-top { flex-direction:column; } .hu-top > .hu-side { width:100%; } }
.hu-bars { display:flex; align-items:stretch; gap:4px; height:128px; margin-bottom:12px; }
.hu-bar { flex:1; height:100%; display:flex; flex-direction:column; justify-content:flex-end; }
.hu-seg-cache-read { background:var(--muted); border-top-left-radius:2px; border-top-right-radius:2px; }
.hu-seg-cache-create { background:var(--danger); }
.hu-seg-output { background:var(--warn); }
.hu-seg-input { background:var(--accent); border-bottom-left-radius:2px; border-bottom-right-radius:2px; }
.hu-bar > :first-child { border-top-left-radius:2px; border-top-right-radius:2px; }
.hu-days { display:flex; gap:4px; font-size:10px; line-height:16px; color:var(--muted); }
.hu-days > span { flex:1; text-align:center; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.hu-legend { display:flex; gap:16px; margin-top:12px; font-size:12px; line-height:16px; color:var(--muted); justify-content:center; flex-wrap:wrap; }
.hu-legend > span { display:flex; align-items:center; gap:4px; }
.hu-swatch { width:12px; height:12px; border-radius:2px; display:inline-block; }
.hu-table-card { margin:0 !important; }
.hu-table { width:100%; border-collapse:collapse; font-size:14px; line-height:20px; font-variant-numeric:tabular-nums; }
.hu-table th { text-align:left; color:var(--muted); font-size:12px; line-height:16px; text-transform:uppercase; letter-spacing:.04em; font-weight:500; padding:8px 10px; border-bottom:1px solid var(--border); }
.hu-table td { padding:8px 10px; border-bottom:1px solid var(--border); color:var(--text); }
.hu-table tr:last-child td { border-bottom:0; }
.hu-loading { height:160px; width:100%; border-radius:4px; }
.hu-loading-line { height:16px; width:100%; border-radius:4px; }
.hu-center { flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; padding:48px 0; }
`
