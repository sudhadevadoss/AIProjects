/** The single-page command-center UI (no build step, no external assets). */
export const PAGE = /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Claudeforce · Command Center</title>
<style>
:root {
  color-scheme: light;
  --bg: #f6f6f4; --surface: #ffffff; --border: #e4e4e0; --muted-bg: #f1f1ee;
  --text: #191919; --text-2: #666666; --link: #1b64be;
  --series: #257de0; --track: #eef3fb;
  --good: #0aac23; --good-text: #006c10; --warn: #fbb315; --serious: #f18a59; --critical: #dc3c3d; --critical-text: #b32627;
  --radius: 10px;
}
@media (prefers-color-scheme: dark) {
  :root:where(:not([data-theme="light"])) {
    color-scheme: dark;
    --bg: #111111; --surface: #191919; --border: #2c2c2c; --muted-bg: #222222;
    --text: #efefef; --text-2: #9c9c9c; --link: #84b9f3;
    --series: #338ced; --track: #1f2633; --good-text: #4cd463; --critical-text: #f07c7d;
  }
}
:root[data-theme="dark"] {
  color-scheme: dark;
  --bg: #111111; --surface: #191919; --border: #2c2c2c; --muted-bg: #222222;
  --text: #efefef; --text-2: #9c9c9c; --link: #84b9f3;
  --series: #338ced; --track: #1f2633; --good-text: #4cd463; --critical-text: #f07c7d;
}
* { box-sizing: border-box; }
body { margin: 0; font: 14px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--text); }
a { color: var(--link); text-decoration: none; }
a:hover { text-decoration: underline; }
header { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 20px; padding: 16px 24px; background: var(--surface); border-bottom: 1px solid var(--border); position: sticky; top: 0; z-index: 5; }
header h1 { font-size: 18px; margin: 0; }
header .sub { color: var(--text-2); }
header .controls { margin-left: auto; display: flex; gap: 8px; align-items: center; }
input, button { font: inherit; color: inherit; background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 6px 10px; }
button { cursor: pointer; }
button:hover { background: var(--muted-bg); }
main { padding: 20px 24px 40px; max-width: 1500px; margin: 0 auto; }
.kpis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; margin-bottom: 20px; }
.kpi { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 12px 14px; }
.kpi .label { color: var(--text-2); font-size: 12px; }
.kpi .value { font-size: 24px; font-weight: 600; font-variant-numeric: tabular-nums; margin-top: 2px; }
.kpi .note { color: var(--text-2); font-size: 12px; }
.grid { display: grid; grid-template-columns: repeat(12, 1fr); gap: 16px; }
.card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 14px 16px; min-width: 0; }
.card h2 { font-size: 14px; margin: 0 0 10px; display: flex; align-items: baseline; gap: 8px; }
.card h2 .count { color: var(--text-2); font-weight: 400; }
.span-4 { grid-column: span 4; } .span-5 { grid-column: span 5; } .span-6 { grid-column: span 6; } .span-7 { grid-column: span 7; } .span-8 { grid-column: span 8; } .span-12 { grid-column: span 12; }
@media (max-width: 800px) { .kpis { grid-template-columns: repeat(2, 1fr); } }
@media (max-width: 1100px) { .span-4, .span-5, .span-6, .span-7, .span-8 { grid-column: span 12; } }
table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
th { text-align: left; font-weight: 500; color: var(--text-2); font-size: 12px; padding: 4px 8px 6px 0; border-bottom: 1px solid var(--border); }
td { padding: 7px 8px 7px 0; border-bottom: 1px solid var(--border); vertical-align: top; }
tr:last-child td { border-bottom: 0; }
.num { text-align: right; }
.muted { color: var(--text-2); }
.small { font-size: 12px; }
.empty { color: var(--text-2); padding: 8px 0; }
.list { list-style: none; margin: 0; padding: 0; }
.list li { display: flex; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--border); }
.list li:last-child { border-bottom: 0; }
.when { width: 74px; flex: none; color: var(--text-2); font-variant-numeric: tabular-nums; font-size: 12px; padding-top: 1px; }
.grow { flex: 1; min-width: 0; }
.pill { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; padding: 1px 7px; border-radius: 999px; background: var(--muted-bg); color: var(--text-2); white-space: nowrap; }
.status { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; white-space: nowrap; }
.dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.kind { font-size: 11px; color: var(--text-2); text-transform: uppercase; letter-spacing: .04em; }
.flag { padding: 9px 0; border-bottom: 1px solid var(--border); display: flex; gap: 10px; }
.flag:last-child { border-bottom: 0; }
.flag .icon { width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; color: #fff; font-size: 12px; font-weight: 700; flex: none; margin-top: 1px; }
.score { display: flex; align-items: center; gap: 8px; }
.score .track { flex: 1; height: 6px; background: var(--track); border-radius: 3px; min-width: 50px; }
.score .fill { height: 100%; background: var(--series); border-radius: 3px; }
.reasons { color: var(--text-2); font-size: 12px; }
.bars { display: grid; grid-template-columns: minmax(110px, auto) 1fr; gap: 8px 12px; align-items: center; }
.bars .lbl { font-size: 12px; color: var(--text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bars .row { display: flex; align-items: center; gap: 8px; cursor: default; }
.bars .bar { height: 18px; background: var(--series); border-radius: 0 4px 4px 0; min-width: 2px; }
.bars .val { font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap; }
#tip { position: fixed; pointer-events: none; background: var(--surface); color: var(--text); border: 1px solid var(--border); border-radius: 8px; padding: 6px 10px; font-size: 12px; box-shadow: 0 4px 14px rgba(0,0,0,.12); display: none; z-index: 20; }
.banner { background: var(--surface); border: 1px solid var(--critical); border-radius: var(--radius); padding: 14px 16px; margin-bottom: 16px; }
.loading { opacity: .55; transition: opacity .2s; }
details summary { cursor: pointer; color: var(--text-2); font-size: 12px; }
</style>
</head>
<body>
<header>
  <div>
    <h1>Sales Rep Command Center</h1>
    <div class="sub" id="sub">Loading…</div>
  </div>
  <form class="controls" id="repForm">
    <input id="rep" placeholder="Rep (blank = me)" aria-label="Rep name, username or Id">
    <button type="submit">View</button>
    <button type="button" id="refresh" title="Re-query Salesforce">↻ Refresh</button>
    <button type="button" id="theme" title="Toggle light / dark">◐</button>
  </form>
</header>
<main id="main"></main>
<div id="tip" role="tooltip"></div>
<script>
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => n == null ? '–' : '$' + (Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(n % 1e6 ? 1 : 0) + 'M' : Math.abs(n) >= 1e3 ? Math.round(n / 1e3) + 'K' : Math.round(n));
const fullMoney = (n) => n == null ? '–' : '$' + Math.round(n).toLocaleString();
const fmtDate = (d) => d ? new Date(d + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : '';
const fmtTime = (iso) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
let D = null;
const link = (id, text) => id && D ? '<a href="' + esc(D.instanceUrl + '/' + id) + '" target="_blank" rel="noopener">' + esc(text) + '</a>' : esc(text);
const STATUS = {
  good: ['var(--good)', '✓'], warning: ['var(--warn)', '!'], serious: ['var(--serious)', '!'], critical: ['var(--critical)', '✕']
};
const badge = (level, label) => '<span class="status"><span class="dot" style="background:' + STATUS[level][0] + '"></span>' + esc(label) + '</span>';
const healthBadge = (h) => badge(h === 'Healthy' ? 'good' : h === 'Watch' ? 'warning' : 'critical', h);
const card = (cls, title, count, body) => '<section class="card ' + cls + '"><h2>' + esc(title) + (count != null ? ' <span class="count">' + esc(count) + '</span>' : '') + '</h2>' + body + '</section>';
const empty = (t) => '<div class="empty">' + esc(t) + '</div>';

function kpis(k) {
  const tiles = [
    ['Open pipeline', money(k.openPipeline), k.openOppCount + ' open deals'],
    ['Weighted pipeline', money(k.weightedPipeline), 'by probability'],
    ['Closing in 30 days', money(k.closingNext30), ''],
    ['Won this quarter', money(k.wonThisQuarter), k.wonCountThisQuarter + ' deals'],
    ['Win rate (90d)', k.winRateLast90 == null ? '–' : k.winRateLast90 + '%', ''],
    ['Meetings today', k.meetingsToday, k.meetingsNext7 + ' next 7 days'],
    ['Overdue tasks', k.overdueTasks, k.tasksDueToday + ' due today'],
    ['Activity (7d)', k.callsLast7 + k.emailsLast7 + k.otherTasksLast7 + k.meetingsHeldLast7, k.callsLast7 + ' calls · ' + k.emailsLast7 + ' emails · ' + k.meetingsHeldLast7 + ' mtgs'],
    ['Open cases', k.openCases, k.escalatedCases + ' escalated'],
    ['Open leads', k.openLeads, k.newLeadsLast7 + ' new this week']
  ];
  return '<div class="kpis">' + tiles.map(([l, v, n]) => '<div class="kpi"><div class="label">' + esc(l) + '</div><div class="value">' + esc(v) + '</div><div class="note">' + esc(n) + '</div></div>').join('') + '</div>';
}

function agendaItem(a, showDate) {
  const when = a.kind === 'Meeting' ? (a.isAllDay ? 'All day' : fmtTime(a.startTime)) : (a.isOverdue ? 'Overdue' : 'Due');
  const rel = [a.relatedName ? link(a.relatedId, a.relatedName) : '', a.whoName ? link(a.whoId, a.whoName) : ''].filter(Boolean).join(' · ');
  return '<li><div class="when">' + (showDate ? esc(fmtDate(a.date)) + '<br>' : '') + (a.isOverdue ? '<span style="color:var(--critical-text)">' + esc(when) + '</span>' : esc(when)) + '</div>' +
    '<div class="grow"><div><span class="kind">' + esc(a.kind) + '</span> ' + link(a.id, a.subject) + '</div>' +
    (rel ? '<div class="small muted">' + rel + (a.location ? ' · ' + esc(a.location) : '') + '</div>' : '') +
    (a.isImportant ? '<div style="margin-top:3px"><span class="pill">★ ' + esc(a.importance) + '</span></div>' : '') + '</div></li>';
}
const agenda = (xs, showDate, none) => xs.length ? '<ul class="list">' + xs.map((a) => agendaItem(a, showDate)).join('') + '</ul>' : empty(none);

function likely(xs) {
  if (!xs.length) return empty('No deals scored 50+ in the next 90 days.');
  return '<table><thead><tr><th>Deal</th><th>Stage</th><th class="num">Amount</th><th>Close</th><th style="width:28%">Score</th></tr></thead><tbody>' +
    xs.map((o) => '<tr><td>' + link(o.id, o.name) + '<div class="small muted">' + link(o.accountId, o.accountName) + '</div>' +
      '<details><summary>Why this score</summary><div class="reasons">' + o.reasons.map(esc).join('<br>') + '</div></details></td>' +
      '<td class="small">' + esc(o.stageName) + '</td><td class="num">' + money(o.amount) + '</td>' +
      '<td class="small">' + esc(fmtDate(o.closeDate)) + '<div class="muted">' + (o.daysToClose < 0 ? -o.daysToClose + 'd overdue' : 'in ' + o.daysToClose + 'd') + '</div></td>' +
      '<td><div class="score"><div class="track"><div class="fill" style="width:' + o.score + '%"></div></div><b>' + o.score + '</b></div></td></tr>').join('') + '</tbody></table>';
}

function flags(xs, total, type) {
  if (!xs.length) return empty(type === 'red' ? 'No red flags – nice.' : 'No green flags yet.');
  const [color, icon] = type === 'red' ? STATUS.critical : STATUS.good;
  return xs.map((f) => '<div class="flag"><span class="icon" style="background:' + color + '" aria-hidden="true">' + icon + '</span><div class="grow">' +
    '<div><span class="kind">' + esc(f.category) + '</span>' + (f.amount ? ' <span class="pill">' + money(f.amount) + '</span>' : '') + '</div>' +
    '<div>' + (f.recordId ? link(f.recordId, f.title) : esc(f.title)) + '</div><div class="small muted">' + esc(f.detail) + '</div></div></div>').join('') +
    (total > xs.length ? '<div class="small muted" style="padding-top:6px">+' + (total - xs.length) + ' more</div>' : '');
}

function accounts(xs) {
  if (!xs.length) return empty('No accounts yet.');
  return '<table><thead><tr><th>#</th><th>Account</th><th>Industry</th><th class="num">Open pipeline</th><th class="num">Won (12m)</th><th>Last activity</th><th>Health</th></tr></thead><tbody>' +
    xs.map((a) => '<tr><td class="muted">' + a.rank + '</td><td>' + link(a.id, a.name) + (a.openOppCount ? '<div class="small muted">' + a.openOppCount + ' open deal(s)</div>' : '') + '</td>' +
      '<td class="small">' + esc(a.industry ?? '–') + '</td><td class="num">' + money(a.openPipeline) + '</td><td class="num">' + money(a.wonLast12) + '</td>' +
      '<td class="small">' + (a.daysSinceActivity == null ? '<span class="muted">Never</span>' : a.daysSinceActivity === 0 ? 'Today' : a.daysSinceActivity + 'd ago') + '</td><td>' + healthBadge(a.health) + '</td></tr>').join('') + '</tbody></table>';
}

function stageChart(xs) {
  if (!xs.length) return empty('No open pipeline.');
  const max = Math.max(...xs.map((s) => s.amount), 1);
  return '<div class="bars" role="img" aria-label="Open pipeline by stage">' + xs.map((s) =>
    '<div class="lbl" title="' + esc(s.stageName) + '">' + esc(s.stageName) + '</div>' +
    '<div class="row" data-tip="' + esc(s.stageName + ': ' + fullMoney(s.amount) + ' across ' + s.count + ' deal(s)') + '">' +
    '<div class="bar" style="width:' + Math.max(1, (s.amount / max) * 82) + '%"></div><span class="val">' + money(s.amount) + ' · ' + s.count + '</span></div>').join('') + '</div>' +
    '<details style="margin-top:10px"><summary>Table view</summary><table><thead><tr><th>Stage</th><th class="num">Amount</th><th class="num">Deals</th></tr></thead><tbody>' +
    xs.map((s) => '<tr><td>' + esc(s.stageName) + '</td><td class="num">' + fullMoney(s.amount) + '</td><td class="num">' + s.count + '</td></tr>').join('') + '</tbody></table></details>';
}

function cases(xs) {
  if (!xs.length) return empty('No open cases on your accounts.');
  const lvl = (c) => c.isEscalated ? ['critical', 'Escalated'] : c.priority === 'High' ? ['serious', 'High'] : c.priority === 'Medium' ? ['warning', 'Medium'] : ['good', c.priority || 'Low'];
  return '<table><thead><tr><th>Case</th><th>Account</th><th>Priority</th><th>Status</th><th class="num">Age</th></tr></thead><tbody>' +
    xs.map((c) => '<tr><td>' + link(c.id, c.subject) + '<div class="small muted">' + esc(c.caseNumber) + '</div></td><td class="small">' + link(c.accountId, c.accountName) +
      (c.isTopAccount ? ' <span class="pill">Top 10</span>' : '') + '</td><td>' + badge(...lvl(c)) + '</td><td class="small">' + esc(c.status) + '</td><td class="num small">' + c.ageDays + 'd</td></tr>').join('') + '</tbody></table>';
}

function leads(xs) {
  if (!xs.length) return empty('No open leads.');
  const lvl = (r) => r === 'Hot' ? 'critical' : r === 'Warm' ? 'serious' : 'warning';
  return '<table><thead><tr><th>Lead</th><th>Company</th><th>Rating</th><th>Status</th><th>Source</th></tr></thead><tbody>' +
    xs.map((l) => '<tr><td>' + link(l.id, l.name) + '<div class="small muted">' + esc(l.title) + '</div></td><td class="small">' + esc(l.company) + '</td>' +
      '<td>' + (l.rating ? badge(lvl(l.rating), l.rating) : '<span class="muted">–</span>') + '</td><td class="small">' + esc(l.status) + '</td><td class="small muted">' + esc(l.leadSource) + '</td></tr>').join('') + '</tbody></table>';
}

function render(d) {
  D = d;
  $('#sub').textContent = d.rep.name + ' · ' + new Date(d.today + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) +
    ' · updated ' + fmtTime(d.generatedAt) + (d.rep.name !== d.signedInAs ? ' · viewing as ' + d.signedInAs : '');
  $('#main').innerHTML = kpis(d.kpis) + '<div class="grid">' +
    card('span-5', "Today's agenda", d.todayAgenda.length, agenda(d.todayAgenda, false, 'Nothing scheduled today.')) +
    card('span-7', 'Likely to close', d.likelyToClose.length, likely(d.likelyToClose)) +
    card('span-6', 'Red flags', d.redFlagTotal, flags(d.redFlags, d.redFlagTotal, 'red')) +
    card('span-6', 'Green flags', d.greenFlagTotal, flags(d.greenFlags, d.greenFlagTotal, 'green')) +
    card('span-8', 'Top 10 accounts', null, accounts(d.topAccounts)) +
    card('span-4', 'Pipeline by stage', null, stageChart(d.pipelineByStage)) +
    card('span-5', 'Next 7 days', d.next7Days.length, agenda(d.next7Days, true, 'Nothing in the next 7 days.')) +
    card('span-7', 'Open cases on your accounts', d.kpis.openCases, cases(d.openCases)) +
    card('span-12', 'Open leads', d.kpis.openLeads, leads(d.leads)) +
    '</div>';
}

async function load(refresh) {
  $('#main').classList.add('loading');
  const rep = $('#rep').value.trim();
  const qs = new URLSearchParams({ ...(rep ? { rep } : {}), ...(refresh ? { refresh: '1' } : {}) });
  try {
    const res = await fetch('/api/dashboard?' + qs);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
    render(data);
  } catch (e) {
    $('#sub').textContent = 'Could not load';
    $('#main').innerHTML = '<div class="banner"><b>Could not load the command center.</b><div class="muted">' + esc(e.message) + '</div></div>';
  } finally {
    $('#main').classList.remove('loading');
  }
}

$('#repForm').addEventListener('submit', (e) => { e.preventDefault(); load(false); });
$('#refresh').addEventListener('click', () => load(true));
$('#theme').addEventListener('click', () => {
  const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'light' : 'dark';
});
const tip = $('#tip');
document.addEventListener('mousemove', (e) => {
  const t = e.target.closest && e.target.closest('[data-tip]');
  if (!t) { tip.style.display = 'none'; return; }
  tip.textContent = t.dataset.tip;
  tip.style.display = 'block';
  tip.style.left = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8) + 'px';
  tip.style.top = (e.clientY + 14) + 'px';
});
load(false);
</script>
</body>
</html>`;
