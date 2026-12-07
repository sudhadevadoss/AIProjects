import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, computeDashboard, daysBetween, rankAccounts, scoreOpp, type RawData } from '../src/dashboard/compute.js';

const today = '2026-12-07';
const now = new Date(2026, 11, 7, 10, 0, 0); // local 10:00
const d = (n: number) => addDays(today, n);
const sfDt = (date: string, hh: number) => new Date(`${date}T${String(hh).padStart(2, '0')}:00:00`).toISOString().replace('Z', '+0000');

function fixture(): RawData {
    const openOpps = [
        { Id: 'o1', Name: 'Hot Deal', AccountId: 'a0', Account: { Name: 'Acme' }, StageName: 'Negotiation/Review', Amount: 250000,
          Probability: 90, CloseDate: d(10), LastActivityDate: d(-1), ForecastCategoryName: 'Commit', NextStep: 'Send contract', CreatedDate: sfDt(d(-60), 9) },
        { Id: 'o2', Name: 'Past Due Deal', AccountId: 'a1', Account: { Name: 'Globex' }, StageName: 'Proposal/Price Quote', Amount: 120000,
          Probability: 75, CloseDate: d(-5), LastActivityDate: d(-30), ForecastCategoryName: 'BestCase', NextStep: null, CreatedDate: sfDt(d(-90), 9) },
        { Id: 'o3', Name: 'Shaky Deal', AccountId: 'a2', Account: { Name: 'Initech' }, StageName: 'Qualification', Amount: 80000,
          Probability: 20, CloseDate: d(15), LastActivityDate: null, ForecastCategoryName: 'Pipeline', NextStep: null, CreatedDate: sfDt(d(-3), 9) },
        { Id: 'o4', Name: 'Future Deal', AccountId: 'a3', Account: { Name: 'Umbrella' }, StageName: 'Value Proposition', Amount: 60000,
          Probability: 50, CloseDate: d(200), LastActivityDate: d(-2), ForecastCategoryName: 'Pipeline', NextStep: 'Demo', CreatedDate: sfDt(d(-20), 9) }
    ];
    const wonOpps = [{ Id: 'w1', Name: 'Won Deal', AccountId: 'a4', Account: { Name: 'Hooli' }, Amount: 90000, CloseDate: d(-3) }];
    const openTasks = [
        { Id: 't1', Subject: 'Follow up on proposal', ActivityDate: today, Priority: 'High', WhatId: 'o1', What: { Name: 'Hot Deal' } },
        { Id: 't2', Subject: 'Overdue call', ActivityDate: d(-2), Priority: 'Normal', TaskSubtype: 'Call', WhatId: 'o2', What: { Name: 'Past Due Deal' } },
        { Id: 't3', Subject: 'Prep QBR deck', ActivityDate: d(3), Priority: 'Normal', WhatId: 'a0', What: { Name: 'Acme' } }
    ];
    const events = [
        { Id: 'e1', Subject: 'Acme sync', StartDateTime: sfDt(today, 14), EndDateTime: sfDt(today, 15), ActivityDate: today, WhatId: 'a0', What: { Name: 'Acme' } },
        { Id: 'e2', Subject: 'Acme demo', StartDateTime: sfDt(d(2), 9), EndDateTime: sfDt(d(2), 10), ActivityDate: d(2), WhatId: 'a0', What: { Name: 'Acme' } },
        { Id: 'e3', Subject: 'Last week', StartDateTime: sfDt(d(-3), 9), EndDateTime: sfDt(d(-3), 10), ActivityDate: d(-3), WhatId: 'a1' }
    ];
    const accountRecords = ['Acme', 'Globex', 'Initech', 'Umbrella', 'Hooli'].map((Name, i) => ({
        Id: `a${i}`, Name, Industry: 'Technology', AnnualRevenue: 1_000_000 * (i + 1), LastActivityDate: i === 0 ? d(-1) : i === 1 ? d(-40) : d(-20)
    }));
    for (let i = 5; i < 12; i++) accountRecords.push({ Id: `a${i}`, Name: `Owned ${i}`, Industry: 'Retail', AnnualRevenue: 100 * i, LastActivityDate: d(-5) });
    return {
        openOpps, wonOpps, lostLast90: 1, openTasks, events,
        doneTasks: [{ Id: 'x1', TaskSubtype: 'Call' }, { Id: 'x2', TaskSubtype: 'Email' }, { Id: 'x3', TaskSubtype: 'Task' }],
        stageOrder: ['Qualification', 'Value Proposition', 'Proposal/Price Quote', 'Negotiation/Review'],
        rankedAccounts: rankAccounts(openOpps, wonOpps),
        accountRecords
    };
}

const dash = () => computeDashboard(fixture(), { today, now, rep: { id: '005000000000001', name: 'Test Rep' } });

test('date helpers', () => {
    assert.equal(addDays('2026-12-30', 3), '2027-01-02');
    assert.equal(daysBetween('2026-12-01', '2026-12-07'), 6);
});

test('KPIs', () => {
    const { kpis } = dash();
    assert.equal(kpis.openOppCount, 4);
    assert.equal(kpis.openPipeline, 510000);
    assert.equal(kpis.closingNext30, 330000);
    assert.equal(kpis.wonThisQuarter, 90000);
    assert.equal(kpis.winRateLast90, 50);
    assert.equal(kpis.overdueTasks, 1);
    assert.equal(kpis.tasksDueToday, 1);
    assert.equal(kpis.meetingsToday, 1);
    assert.equal(kpis.meetingsNext7, 2);
    assert.equal(kpis.meetingsHeldLast7, 1);
    assert.deepEqual([kpis.callsLast7, kpis.emailsLast7, kpis.otherTasksLast7], [1, 1, 1]);
});

test('top 10 accounts ranked by pipeline + won, filled with owned accounts', () => {
    const { topAccounts } = dash();
    assert.equal(topAccounts.length, 10);
    assert.equal(topAccounts[0].name, 'Acme');
    assert.equal(topAccounts[0].rank, 1);
    assert.equal(topAccounts[0].health, 'Healthy');
    assert.equal(topAccounts.find((a) => a.name === 'Globex')?.health, 'At Risk');
});

test('likely to close: hot deal first, far-out and overdue/stale deals excluded', () => {
    const { likelyToClose } = dash();
    assert.equal(likelyToClose[0].name, 'Hot Deal');
    assert.equal(likelyToClose[0].score, 100);
    const names = likelyToClose.map((o) => o.name);
    assert.ok(!names.includes('Future Deal'), 'beyond 90-day horizon');
    assert.ok(!names.includes('Past Due Deal'), '75 - 15 - 20 = 40 < 50');
});

test('score explains itself', () => {
    const r = scoreOpp({ Id: 'x', Name: 'x', StageName: 'Proposal', Probability: 75, CloseDate: d(-1), LastActivityDate: null }, today);
    assert.equal(r.score, 40);
    assert.equal(r.reasons.length, 3);
});

test('agenda: today has overdue + due + meeting, important items marked', () => {
    const { todayAgenda, next7Days } = dash();
    assert.deepEqual(todayAgenda.map((a) => a.id), ['t2', 't1', 'e1']);
    assert.ok(todayAgenda.every((a) => a.isImportant));
    assert.deepEqual(next7Days.map((a) => a.id), ['e2', 't3']);
    assert.match(next7Days[0].importance, /Top-10 account/);
});

test('red and green flags', () => {
    const { redFlags, greenFlags } = dash();
    const red = new Set(redFlags.map((f) => f.category));
    for (const c of ['Overdue Tasks', 'Past Due Deal', 'Stalled Deal', 'Low Confidence, Closing Soon', 'Key Account Going Cold']) {
        assert.ok(red.has(c), `missing red flag ${c}`);
    }
    assert.equal(redFlags[0].category, 'Overdue Tasks', 'summary flag first');
    const green = new Set(greenFlags.map((f) => f.category));
    for (const c of ['Hot Deal', 'New Opportunity', 'Key Account Engaged', 'Closed Won']) {
        assert.ok(green.has(c), `missing green flag ${c}`);
    }
});

test('pipeline by stage follows stage order', () => {
    const { pipelineByStage } = dash();
    assert.deepEqual(pipelineByStage.map((s) => s.stageName), ['Qualification', 'Value Proposition', 'Proposal/Price Quote', 'Negotiation/Review']);
});

test('empty rep gets an empty, valid dashboard', () => {
    const empty = computeDashboard(
        { openOpps: [], wonOpps: [], lostLast90: 0, openTasks: [], events: [], doneTasks: [], stageOrder: [], rankedAccounts: [], accountRecords: [] },
        { today, now, rep: { id: '005000000000001', name: 'New Rep' } }
    );
    assert.equal(empty.kpis.winRateLast90, null);
    assert.equal(empty.redFlags.length, 0);
    assert.equal(empty.topAccounts.length, 0);
});

test('topFlags keeps every category when truncating', async () => {
    const { topFlags } = await import('../src/dashboard/compute.js');
    const mk = (category: string, amount: number) => ({ type: 'green' as const, category, title: category, detail: '', recordId: null, amount });
    const flags = [...Array.from({ length: 15 }, (_, i) => mk('New Opportunity', 1000 - i)), mk('Closed Won', 5)];
    const order = (a: { amount: number | null }, b: { amount: number | null }) => (b.amount ?? 0) - (a.amount ?? 0);
    const out = topFlags(flags, order, 12);
    assert.equal(out.length, 12);
    assert.ok(out.some((f) => f.category === 'Closed Won'));
    assert.equal(out.at(-1)!.category, 'Closed Won', 'still ranked by amount');
});

test('future LastActivityDate (a booked meeting) counts as activity today, never negative', async () => {
    const { daysSince } = await import('../src/dashboard/compute.js');
    assert.equal(daysSince(d(3), today), 0);
    assert.equal(daysSince(d(-4), today), 4);
    assert.equal(daysSince(null, today), null);
});
