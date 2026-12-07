/**
 * Pure functions that turn raw Salesforce records into the command-center view.
 * No I/O here, so the business rules are easy to unit test and tune.
 */
import type { SfRecord } from '../salesforce/client.js';

export const RULES = {
    STALE_DEAL_DAYS: 14, // open deal with no activity for longer => red flag
    COLD_ACCOUNT_DAYS: 30, // top-10 account with no activity for longer => red flag
    LIKELY_MIN_SCORE: 50, // minimum score to appear in "likely to close"
    HORIZON_DAYS: 90, // only deals closing within this window are scored
    HOT_DEAL_PROBABILITY: 70,
    LIST_LIMIT: 10,
    FLAG_LIMIT: 12
};

// ----------------------------------------------------------------- types

export interface Kpis {
    openPipeline: number;
    weightedPipeline: number;
    openOppCount: number;
    closingNext30: number;
    wonThisQuarter: number;
    wonCountThisQuarter: number;
    winRateLast90: number | null;
    meetingsToday: number;
    meetingsNext7: number;
    meetingsHeldLast7: number;
    tasksDueToday: number;
    overdueTasks: number;
    callsLast7: number;
    emailsLast7: number;
    otherTasksLast7: number;
    openCases: number;
    escalatedCases: number;
    openLeads: number;
    newLeadsLast7: number;
}

export interface CaseRow {
    id: string;
    caseNumber: string | null;
    subject: string;
    status: string | null;
    priority: string | null;
    isEscalated: boolean;
    accountId: string | null;
    accountName: string | null;
    isTopAccount: boolean;
    ageDays: number;
}

export interface LeadRow {
    id: string;
    name: string;
    company: string | null;
    title: string | null;
    status: string | null;
    rating: string | null;
    leadSource: string | null;
    ageDays: number;
}

export interface RankedAccount {
    id: string;
    openPipeline: number;
    wonLast12: number;
    openOppCount: number;
}

export interface AccountRow extends RankedAccount {
    rank: number;
    name: string;
    industry: string | null;
    rating: string | null;
    annualRevenue: number | null;
    lastActivityDate: string | null;
    daysSinceActivity: number | null;
    health: 'Healthy' | 'Watch' | 'At Risk';
}

export interface OppRow {
    id: string;
    name: string;
    accountId: string | null;
    accountName: string | null;
    stageName: string;
    amount: number | null;
    probability: number | null;
    closeDate: string;
    daysToClose: number;
    nextStep: string | null;
    forecastCategory: string | null;
    score: number;
    reasons: string[];
}

export interface ActivityRow {
    id: string;
    kind: 'Meeting' | 'Call' | 'Email' | 'Task';
    subject: string;
    date: string;
    startTime: string | null;
    endTime: string | null;
    isAllDay: boolean;
    location: string | null;
    isOverdue: boolean;
    isImportant: boolean;
    importance: string;
    priority: string | null;
    status: string | null;
    relatedId: string | null;
    relatedName: string | null;
    whoId: string | null;
    whoName: string | null;
}

export interface Flag {
    type: 'red' | 'green';
    category: string;
    title: string;
    detail: string;
    recordId: string | null;
    amount: number | null;
}

export interface StageRow {
    stageName: string;
    amount: number;
    count: number;
}

export interface Dashboard {
    rep: { id: string; name: string };
    today: string;
    generatedAt: string;
    kpis: Kpis;
    topAccounts: AccountRow[];
    likelyToClose: OppRow[];
    todayAgenda: ActivityRow[];
    next7Days: ActivityRow[];
    pipelineByStage: StageRow[];
    openCases: CaseRow[];
    leads: LeadRow[];
    redFlags: Flag[];
    greenFlags: Flag[];
    redFlagTotal: number;
    greenFlagTotal: number;
}

export interface RawData {
    openOpps: SfRecord[];
    wonOpps: SfRecord[];
    lostLast90: number;
    openTasks: SfRecord[];
    events: SfRecord[];
    doneTasks: SfRecord[];
    stageOrder: string[];
    rankedAccounts: RankedAccount[];
    accountRecords: SfRecord[];
    /** Open cases on the rep's top / owned accounts (optional: object may be hidden). */
    cases?: SfRecord[];
    /** The rep's open, unconverted leads (optional). */
    leads?: SfRecord[];
}

// ----------------------------------------------------------------- dates
// Salesforce Dates are 'YYYY-MM-DD' strings; keep them as strings (they compare
// correctly as text) and do day math in UTC to avoid DST drift.

export function localDateStr(d: Date = new Date()): string {
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function addDays(dateStr: string, n: number): string {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Whole days from a to b (b - a). */
export function daysBetween(a: string, b: string): number {
    return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

/** Salesforce datetimes look like 2026-12-07T17:00:00.000+0000 */
export function parseSfDatetime(s: string | null | undefined): Date | null {
    return s ? new Date(s.replace(/([+-]\d{2})(\d{2})$/, '$1:$2')) : null;
}

/**
 * Days since a LastActivityDate, never negative: Salesforce sets LastActivityDate from future
 * meetings too, and a booked meeting counts as activity today.
 */
export function daysSince(lastActivityDate: string | null | undefined, today: string): number | null {
    return lastActivityDate ? Math.max(0, daysBetween(lastActivityDate, today)) : null;
}

export function localMidnight(dateStr: string): Date {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d);
}

const num = (v: unknown): number => (typeof v === 'number' ? v : 0);

// -------------------------------------------------------------- accounts

/** Rank accounts by open pipeline + closed-won (last 12 months) from the rep's deals. */
export function rankAccounts(openOpps: SfRecord[], wonOpps: SfRecord[]): RankedAccount[] {
    const map = new Map<string, RankedAccount>();
    const row = (id: string) => {
        let r = map.get(id);
        if (!r) {
            r = { id, openPipeline: 0, wonLast12: 0, openOppCount: 0 };
            map.set(id, r);
        }
        return r;
    };
    for (const o of openOpps) {
        if (!o.AccountId) continue;
        const r = row(o.AccountId);
        r.openPipeline += num(o.Amount);
        r.openOppCount += 1;
    }
    for (const o of wonOpps) {
        if (o.AccountId) row(o.AccountId).wonLast12 += num(o.Amount);
    }
    return [...map.values()].sort((a, b) => b.openPipeline + b.wonLast12 - (a.openPipeline + a.wonLast12));
}

function accountHealth(daysSince: number | null): AccountRow['health'] {
    if (daysSince === null || daysSince > RULES.COLD_ACCOUNT_DAYS) return 'At Risk';
    if (daysSince > RULES.STALE_DEAL_DAYS) return 'Watch';
    return 'Healthy';
}

// ----------------------------------------------------------------- deals

/** Explainable 0-100 "likely to close" score. */
export function scoreOpp(o: SfRecord, today: string): OppRow {
    const reasons: string[] = [];
    const daysToClose = daysBetween(today, o.CloseDate);
    const since = daysSince(o.LastActivityDate, today);

    let score = num(o.Probability);
    reasons.push(`Stage probability ${score}%`);
    if (o.ForecastCategoryName === 'Commit') {
        score += 10;
        reasons.push('+10 forecast is Commit');
    }
    if (since !== null && since <= 7) {
        score += 10;
        reasons.push('+10 activity in the last 7 days');
    } else if (since === null || since > 21) {
        score -= 15;
        reasons.push('-15 no activity in 21+ days');
    }
    if (daysToClose < 0) {
        score -= 20;
        reasons.push('-20 close date has passed');
    } else if (daysToClose <= 30) {
        score += 5;
        reasons.push('+5 closing within 30 days');
    }
    if (typeof o.NextStep === 'string' && o.NextStep.trim()) {
        score += 5;
        reasons.push('+5 next step defined');
    }
    return {
        id: o.Id,
        name: o.Name,
        accountId: o.AccountId ?? null,
        accountName: o.Account?.Name ?? null,
        stageName: o.StageName,
        amount: o.Amount ?? null,
        probability: o.Probability ?? null,
        closeDate: o.CloseDate,
        daysToClose,
        nextStep: o.NextStep ?? null,
        forecastCategory: o.ForecastCategoryName ?? null,
        score: Math.max(0, Math.min(100, Math.round(score))),
        reasons
    };
}

// ----------------------------------------------------------------- flags

/**
 * Keep the most important flags, but never let one noisy category (e.g. ten new opportunities)
 * crowd out the others: the biggest flag of every category is kept first, then the rest by rank.
 */
export function topFlags(sorted: Flag[], order: (a: Flag, b: Flag) => number, limit = RULES.FLAG_LIMIT): Flag[] {
    if (sorted.length <= limit) return sorted;
    const picked = new Set<Flag>();
    const categories = new Set<string>();
    for (const f of sorted) {
        if (picked.size >= limit) break;
        if (!categories.has(f.category)) {
            categories.add(f.category);
            picked.add(f);
        }
    }
    for (const f of sorted) {
        if (picked.size >= limit) break;
        picked.add(f);
    }
    return [...picked].sort(order);
}

// ------------------------------------------------------------- dashboard

export function computeDashboard(
    raw: RawData,
    ctx: { today: string; now: Date; rep: { id: string; name: string } }
): Dashboard {
    const { today, now } = ctx;
    const { openOpps, wonOpps, lostLast90, openTasks, events, doneTasks, stageOrder, rankedAccounts, accountRecords } = raw;

    const [ty, tm] = today.split('-').map(Number);
    const quarterStart = `${ty}-${String(Math.floor((tm - 1) / 3) * 3 + 1).padStart(2, '0')}-01`;
    const in30 = addDays(today, 30);
    const ninetyAgo = addDays(today, -90);
    const thirtyAgo = addDays(today, -30);
    const horizon = addDays(today, RULES.HORIZON_DAYS);
    const fourteenAgo = new Date(localMidnight(today).getTime() - 14 * 86400000);

    // ------------------------------------------------------------ KPIs
    const k: Kpis = {
        openPipeline: 0,
        weightedPipeline: 0,
        openOppCount: 0,
        closingNext30: 0,
        wonThisQuarter: 0,
        wonCountThisQuarter: 0,
        winRateLast90: null,
        meetingsToday: 0,
        meetingsNext7: 0,
        meetingsHeldLast7: 0,
        tasksDueToday: 0,
        overdueTasks: 0,
        callsLast7: 0,
        emailsLast7: 0,
        otherTasksLast7: 0,
        openCases: 0,
        escalatedCases: 0,
        openLeads: 0,
        newLeadsLast7: 0
    };
    const stageMap = new Map<string, StageRow>();
    for (const o of openOpps) {
        const amt = num(o.Amount);
        k.openPipeline += amt;
        k.weightedPipeline += (amt * num(o.Probability)) / 100;
        k.openOppCount += 1;
        if (o.CloseDate >= today && o.CloseDate <= in30) k.closingNext30 += amt;
        const s = stageMap.get(o.StageName) ?? { stageName: o.StageName, amount: 0, count: 0 };
        s.amount += amt;
        s.count += 1;
        stageMap.set(o.StageName, s);
    }
    k.weightedPipeline = Math.round(k.weightedPipeline);
    let wonLast90 = 0;
    for (const o of wonOpps) {
        if (o.CloseDate >= quarterStart) {
            k.wonThisQuarter += num(o.Amount);
            k.wonCountThisQuarter += 1;
        }
        if (o.CloseDate >= ninetyAgo) wonLast90 += 1;
    }
    k.winRateLast90 = wonLast90 + lostLast90 === 0 ? null : Math.round((wonLast90 * 100) / (wonLast90 + lostLast90));
    for (const t of openTasks) {
        if (t.ActivityDate < today) k.overdueTasks += 1;
        else if (t.ActivityDate === today) k.tasksDueToday += 1;
    }
    const eventDate = (e: SfRecord): string => e.ActivityDate || localDateStr(parseSfDatetime(e.StartDateTime) ?? now);
    for (const e of events) {
        const d = eventDate(e);
        const start = parseSfDatetime(e.StartDateTime) ?? now;
        if (d === today) k.meetingsToday += 1;
        if (d >= today) k.meetingsNext7 += 1;
        else if (start < now) k.meetingsHeldLast7 += 1;
    }
    for (const t of doneTasks) {
        if (t.TaskSubtype === 'Call') k.callsLast7 += 1;
        else if (t.TaskSubtype === 'Email' || t.TaskSubtype === 'ListEmail') k.emailsLast7 += 1;
        else k.otherTasksLast7 += 1;
    }

    // ----------------------------------------------- pipeline by stage
    const pipelineByStage: StageRow[] = [];
    for (const name of stageOrder) {
        const s = stageMap.get(name);
        if (s) {
            pipelineByStage.push(s);
            stageMap.delete(name);
        }
    }
    pipelineByStage.push(...stageMap.values());

    // ---------------------------------------------------- top accounts
    const recordById = new Map(accountRecords.map((a) => [a.Id as string, a]));
    const top: RankedAccount[] = rankedAccounts.slice(0, RULES.LIST_LIMIT).map((r) => ({ ...r }));
    const seen = new Set(top.map((r) => r.id));
    // Fewer than 10 accounts with deals? Fill with the rep's biggest owned accounts.
    for (const a of accountRecords) {
        if (top.length >= RULES.LIST_LIMIT) break;
        if (!seen.has(a.Id)) {
            top.push({ id: a.Id, openPipeline: 0, wonLast12: 0, openOppCount: 0 });
            seen.add(a.Id);
        }
    }
    const topAccounts: AccountRow[] = top
        .filter((r) => recordById.has(r.id)) // drop rows the user cannot read
        .map((r) => {
            const a = recordById.get(r.id)!;
            const daysSinceActivity = daysSince(a.LastActivityDate, today);
            return {
                ...r,
                rank: 0,
                name: a.Name,
                industry: a.Industry ?? null,
                rating: a.Rating ?? null,
                annualRevenue: a.AnnualRevenue ?? null,
                lastActivityDate: a.LastActivityDate ?? null,
                daysSinceActivity,
                health: accountHealth(daysSinceActivity)
            };
        })
        .sort(
            (a, b) =>
                b.openPipeline + b.wonLast12 - (a.openPipeline + a.wonLast12) || num(b.annualRevenue) - num(a.annualRevenue)
        )
        .map((r, i) => ({ ...r, rank: i + 1 }));
    const topIds = new Set(topAccounts.map((r) => r.id));

    // ------------------------------------------------- likely to close
    const likelyToClose = openOpps
        .filter((o) => o.CloseDate <= horizon)
        .map((o) => scoreOpp(o, today))
        .filter((r) => r.score >= RULES.LIKELY_MIN_SCORE)
        .sort((a, b) => b.score - a.score || num(b.amount) - num(a.amount))
        .slice(0, RULES.LIST_LIMIT);
    const hotOppIds = new Set(likelyToClose.map((r) => r.id));

    // ------------------------------------------------------ activities
    const markImportance = (a: ActivityRow, highPriority: boolean) => {
        const why: string[] = [];
        if (highPriority) why.push('High priority');
        if (a.relatedId && topIds.has(a.relatedId)) why.push('Top-10 account');
        if (a.relatedId && hotOppIds.has(a.relatedId)) why.push('Deal likely to close');
        if (a.isOverdue) why.push('Overdue');
        a.isImportant = why.length > 0;
        a.importance = why.join(' · ');
    };

    type Sortable = { row: ActivityRow; key: number };
    const todayItems: Sortable[] = [];
    const nextItems: Sortable[] = [];
    const top10Meetings = new Map<string, number>();

    for (const t of openTasks) {
        const kind: ActivityRow['kind'] = t.TaskSubtype === 'Call' ? 'Call' : t.TaskSubtype === 'Email' ? 'Email' : 'Task';
        const row: ActivityRow = {
            id: t.Id,
            kind,
            subject: t.Subject,
            date: t.ActivityDate,
            startTime: null,
            endTime: null,
            isAllDay: false,
            location: null,
            isOverdue: t.ActivityDate < today,
            isImportant: false,
            importance: '',
            priority: t.Priority ?? null,
            status: t.Status ?? null,
            relatedId: t.WhatId ?? null,
            relatedName: t.What?.Name ?? null,
            whoId: t.WhoId ?? null,
            whoName: t.Who?.Name ?? null
        };
        markImportance(row, t.Priority === 'High');
        (t.ActivityDate <= today ? todayItems : nextItems).push({ row, key: localMidnight(t.ActivityDate).getTime() });
    }
    for (const e of events) {
        const d = eventDate(e);
        if (d < today) continue; // past week – KPIs only
        const start = parseSfDatetime(e.StartDateTime);
        const row: ActivityRow = {
            id: e.Id,
            kind: 'Meeting',
            subject: e.Subject,
            date: d,
            startTime: start?.toISOString() ?? null,
            endTime: parseSfDatetime(e.EndDateTime)?.toISOString() ?? null,
            isAllDay: !!e.IsAllDayEvent,
            location: e.Location ?? null,
            isOverdue: false,
            isImportant: false,
            importance: '',
            priority: null,
            status: null,
            relatedId: e.WhatId ?? null,
            relatedName: e.What?.Name ?? null,
            whoId: e.WhoId ?? null,
            whoName: e.Who?.Name ?? null
        };
        markImportance(row, false);
        if (e.WhatId && topIds.has(e.WhatId)) top10Meetings.set(e.WhatId, (top10Meetings.get(e.WhatId) ?? 0) + 1);
        const key = e.IsAllDayEvent || !start ? localMidnight(d).getTime() : start.getTime();
        (d === today ? todayItems : nextItems).push({ row, key });
    }
    const sorted = (xs: Sortable[]) => xs.sort((a, b) => a.key - b.key).map((x) => x.row);

    // ----------------------------------------------------------- flags
    const redFlags: Flag[] = [];
    const greenFlags: Flag[] = [];
    const flag = (list: Flag[], type: Flag['type'], category: string, title: string, detail: string, recordId?: string | null, amount?: number | null) =>
        list.push({ type, category, title, detail, recordId: recordId ?? null, amount: amount ?? null });

    for (const o of openOpps) {
        const amt = num(o.Amount);
        const since = daysSince(o.LastActivityDate, today);
        if (o.CloseDate < today) {
            flag(redFlags, 'red', 'Past Due Deal', o.Name,
                `Close date passed ${daysBetween(o.CloseDate, today)} day(s) ago – update the close date or stage.`, o.Id, amt);
        } else if (since === null || since > RULES.STALE_DEAL_DAYS) {
            flag(redFlags, 'red', 'Stalled Deal', o.Name,
                `${since === null ? 'No logged activity' : `No activity in ${since} days`} while in ${o.StageName}.`, o.Id, amt);
        }
        if (o.CloseDate >= today && o.CloseDate <= in30 && num(o.Probability) < 50 && amt > 0) {
            flag(redFlags, 'red', 'Low Confidence, Closing Soon', o.Name,
                `Closes ${o.CloseDate} at only ${num(o.Probability)}% probability.`, o.Id, amt);
        }
        if (num(o.Probability) >= RULES.HOT_DEAL_PROBABILITY && since !== null && since <= 7) {
            flag(greenFlags, 'green', 'Hot Deal', o.Name, `Late stage (${o.StageName}) with activity in the last week.`, o.Id, amt);
        }
        const created = parseSfDatetime(o.CreatedDate);
        if (created && created >= fourteenAgo) {
            flag(greenFlags, 'green', 'New Opportunity', o.Name,
                `Created ${String(o.CreatedDate).slice(0, 10)}${o.Account?.Name ? ` for ${o.Account.Name}` : ''}.`, o.Id, amt);
        }
    }
    if (k.overdueTasks > 0) {
        flag(redFlags, 'red', 'Overdue Tasks', `${k.overdueTasks} overdue task(s)`, "Clear or reschedule overdue follow-ups in today's agenda.");
    }
    for (const r of topAccounts) {
        if (r.health === 'At Risk') {
            flag(redFlags, 'red', 'Key Account Going Cold', r.name,
                r.daysSinceActivity === null
                    ? 'Top-10 account with no logged activity.'
                    : `Top-10 account with no activity in ${r.daysSinceActivity} days.`,
                r.id, r.openPipeline);
        }
        const meetings = top10Meetings.get(r.id);
        if (meetings) {
            flag(greenFlags, 'green', 'Key Account Engaged', r.name, `${meetings} meeting(s) booked in the next 7 days.`, r.id, r.openPipeline);
        }
    }
    for (const o of wonOpps) {
        if (o.CloseDate >= thirtyAgo) {
            flag(greenFlags, 'green', 'Closed Won', o.Name,
                `Won on ${o.CloseDate}${o.Account?.Name ? ` – ${o.Account.Name}` : ''}.`, o.Id, o.Amount);
        }
    }
    // ------------------------------------------------- cases & leads
    const ageOf = (created: unknown) => {
        const c = parseSfDatetime(created as string);
        return c ? daysBetween(localDateStr(c), today) : 0;
    };
    const pipelineOf = new Map(topAccounts.map((r) => [r.id, r.openPipeline]));
    const prioRank: Record<string, number> = { High: 0, Medium: 1, Low: 2 };
    const openCases: CaseRow[] = (raw.cases ?? [])
        .map((c) => ({
            id: c.Id,
            caseNumber: c.CaseNumber ?? null,
            subject: c.Subject ?? '(no subject)',
            status: c.Status ?? null,
            priority: c.Priority ?? null,
            isEscalated: !!c.IsEscalated,
            accountId: c.AccountId ?? null,
            accountName: c.Account?.Name ?? null,
            isTopAccount: !!c.AccountId && topIds.has(c.AccountId),
            ageDays: ageOf(c.CreatedDate)
        }))
        .sort((a, b) => +b.isEscalated - +a.isEscalated || (prioRank[a.priority ?? ''] ?? 3) - (prioRank[b.priority ?? ''] ?? 3) || b.ageDays - a.ageDays);
    k.openCases = openCases.length;
    k.escalatedCases = openCases.filter((c) => c.isEscalated).length;
    for (const c of openCases) {
        if (c.isEscalated || (c.priority === 'High' && c.isTopAccount)) {
            flag(redFlags, 'red', 'Customer Issue', c.accountName ?? c.subject,
                `${c.isEscalated ? 'Escalated' : 'High-priority'} case ${c.caseNumber ?? ''} "${c.subject}" open ${c.ageDays} day(s) – check in before pushing the deal.`.replace('  ', ' '),
                c.accountId ?? c.id, c.accountId ? pipelineOf.get(c.accountId) ?? 0 : 0);
        }
    }
    const ratingRank: Record<string, number> = { Hot: 0, Warm: 1, Cold: 2 };
    const leads: LeadRow[] = (raw.leads ?? [])
        .map((l) => ({
            id: l.Id,
            name: l.Name,
            company: l.Company ?? null,
            title: l.Title ?? null,
            status: l.Status ?? null,
            rating: l.Rating ?? null,
            leadSource: l.LeadSource ?? null,
            ageDays: ageOf(l.CreatedDate)
        }))
        .sort((a, b) => (ratingRank[a.rating ?? ''] ?? 3) - (ratingRank[b.rating ?? ''] ?? 3) || a.ageDays - b.ageDays);
    k.openLeads = leads.length;
    k.newLeadsLast7 = leads.filter((l) => l.ageDays <= 7).length;
    const hotLeads = leads.filter((l) => l.rating === 'Hot');
    if (hotLeads.length) {
        flag(greenFlags, 'green', 'Hot Leads', `${hotLeads.length} hot lead(s) to work`,
            hotLeads.slice(0, 3).map((l) => `${l.name}${l.company ? ` (${l.company})` : ''}`).join(', ') + '.');
    }

    // Summary flags (no amount) first, then biggest dollars first.
    const flagSort = (a: Flag, b: Flag) =>
        (a.amount === null ? -1 : 0) - (b.amount === null ? -1 : 0) || num(b.amount) - num(a.amount);
    redFlags.sort(flagSort);
    greenFlags.sort(flagSort);

    return {
        rep: ctx.rep,
        today,
        generatedAt: now.toISOString(),
        kpis: k,
        topAccounts,
        likelyToClose,
        todayAgenda: sorted(todayItems),
        next7Days: sorted(nextItems),
        pipelineByStage,
        openCases: openCases.slice(0, RULES.LIST_LIMIT),
        leads: leads.slice(0, RULES.LIST_LIMIT),
        redFlags: topFlags(redFlags, flagSort),
        greenFlags: topFlags(greenFlags, flagSort),
        redFlagTotal: redFlags.length,
        greenFlagTotal: greenFlags.length
    };
}
