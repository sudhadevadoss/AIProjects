/**
 * The demo dataset must light up every part of the command center. Simulates what Salesforce
 * would return after seeding (LastActivityDate roll-ups included) and runs computeDashboard on it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SfRecord } from '../src/salesforce/client.js';
import { computeDashboard, localDateStr, rankAccounts } from '../src/dashboard/compute.js';
import { ACCOUNTS, accountRecords, activityRecords, caseRecords, contactRecords, leadRecords, opportunityRecords } from '../scripts/seed-plan.js';

const now = new Date();
const today = localDateStr(now);
const stages = {
    open: ['Prospecting', 'Qualification', 'Needs Analysis', 'Value Proposition', 'Id. Decision Makers', 'Perception Analysis', 'Proposal/Price Quote', 'Negotiation/Review'],
    won: 'Closed Won',
    lost: 'Closed Lost'
};

test('seed data exercises every command-center section and flag category', () => {
    const ids = new Map<string, string>();
    const add = (rows: { key: string; record: SfRecord }[]): SfRecord[] => rows.map((r) => (ids.set(r.key, r.key), { ...r.record, Id: r.key }));
    const accounts = add(accountRecords('me'));
    add(contactRecords(ids, 'me'));
    const opps = add(opportunityRecords(ids, 'me', today, stages));
    const acts: SfRecord[] = activityRecords(ids, "me", today).map((a, i) => ({ ...a, Id: `act${i}` }));

    // Salesforce roll-up: LastActivityDate = latest completed task / past event, on the record and its account.
    const dateOf = (a: SfRecord) => (a.attributes.type === 'Event' ? localDateStr(new Date(a.StartDateTime)) : a.ActivityDate);
    const touched = acts.filter((a) => (a.attributes.type === 'Event' ? dateOf(a) <= today : a.Status === 'Completed'));
    const last = new Map<string, string>();
    const bump = (id: string | undefined, d: string) => id && (!last.has(id) || last.get(id)! < d) && last.set(id, d);
    for (const a of touched) {
        bump(a.WhatId, dateOf(a));
        bump(opps.find((o) => o.Id === a.WhatId)?.AccountId ?? a.WhatId, dateOf(a));
    }
    const nameOf = (id: string) => accounts.find((a) => a.Id === id)!.Name;
    const shaped: SfRecord[] = opps.map((o) => ({
        ...o,
        Account: { Name: nameOf(o.AccountId) },
        LastActivityDate: last.get(o.Id) ?? null,
        ForecastCategoryName: o.ForecastCategoryName ?? 'Pipeline',
        CreatedDate: now.toISOString()
    }));
    const openOpps = shaped.filter((o) => !o.StageName.startsWith('Closed'));
    const wonOpps = shaped.filter((o) => o.StageName === 'Closed Won');
    const withWhat = (a: SfRecord) => ({ ...a, What: a.WhatId ? { Name: a.WhatId } : null, Who: a.WhoId ? { Name: a.WhoId } : null });

    const d = computeDashboard(
        {
            openOpps,
            wonOpps,
            lostLast90: shaped.filter((o) => o.StageName === 'Closed Lost').length,
            openTasks: acts.filter((a) => a.attributes.type === 'Task' && a.Status !== 'Completed').map(withWhat),
            events: acts.filter((a) => a.attributes.type === 'Event').map(withWhat),
            doneTasks: acts.filter((a) => a.attributes.type === 'Task' && a.Status === 'Completed' && a.ActivityDate >= localDateStr(new Date(now.getTime() - 7 * 864e5))),
            stageOrder: stages.open,
            rankedAccounts: rankAccounts(openOpps, wonOpps),
            accountRecords: accounts.map((a) => ({ ...a, LastActivityDate: last.get(a.Id) ?? null })),
            cases: caseRecords(ids, 'me').map((c, i) => ({ ...c, Id: `case${i}`, CaseNumber: String(1000 + i), Account: { Name: nameOf(c.AccountId) }, CreatedDate: now.toISOString() })),
            leads: leadRecords('me').map((l, i) => ({ ...l, Id: `lead${i}`, Name: `${l.FirstName} ${l.LastName}`, CreatedDate: now.toISOString() }))
        },
        { today, now, rep: { id: 'me', name: 'Demo Rep' } }
    );

    assert.equal(ACCOUNTS.length, 12);
    assert.equal(d.topAccounts.length, 10);
    assert.ok(d.likelyToClose.length >= 3, 'likely to close');
    assert.equal(d.kpis.meetingsToday, 2);
    assert.ok(d.kpis.meetingsNext7 >= 5);
    assert.ok(d.kpis.meetingsHeldLast7 >= 1);
    assert.ok(d.kpis.overdueTasks >= 2);
    assert.ok(d.kpis.wonThisQuarter > 0);
    assert.ok(d.kpis.winRateLast90 !== null);
    assert.ok(d.kpis.callsLast7 > 0 && d.kpis.emailsLast7 > 0);
    assert.ok(d.todayAgenda.some((a) => a.isImportant));

    const all = (type: 'red' | 'green') =>
        new Set(computeCategories(type === 'red' ? d.redFlags : d.greenFlags));
    assert.equal(d.kpis.openCases, 6);
    assert.equal(d.kpis.escalatedCases, 1);
    assert.equal(d.kpis.openLeads, 8);
    assert.equal(d.leads[0].rating, 'Hot', 'hot leads first');
    assert.ok(d.openCases[0].isEscalated, 'escalated cases first');
    for (const c of ['Customer Issue', 'Past Due Deal', 'Stalled Deal', 'Low Confidence, Closing Soon', 'Overdue Tasks', 'Key Account Going Cold']) {
        assert.ok(all('red').has(c), `red flag: ${c}`);
    }
    for (const c of ['Hot Deal', 'Closed Won', 'Key Account Engaged', 'Hot Leads']) assert.ok(all('green').has(c), `green flag: ${c}`);
});

const computeCategories = (flags: { category: string }[]) => flags.map((f) => f.category);
