/**
 * Headless Salesforce calls (REST + SOQL) that feed computeDashboard().
 * Everything is scoped to OwnerId = the rep; Salesforce sharing rules still apply.
 */
import type { SalesforceClient, SfRecord } from '../salesforce/client.js';
import { soqlId } from '../salesforce/client.js';
import type { Rep } from '../salesforce/auth.js';
import { RULES, addDays, computeDashboard, localDateStr, localMidnight, rankAccounts, type Dashboard } from './compute.js';

/** SOQL datetime literal, e.g. 2026-12-07T08:00:00Z */
const soqlDt = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');

export async function buildDashboard(sf: SalesforceClient, rep: Rep, now: Date = new Date()): Promise<Dashboard> {
    const uid = soqlId(rep.id);
    const today = localDateStr(now);
    const weekEnd = addDays(today, 6);
    const dayStart = localMidnight(today);
    const sevenAgo = new Date(dayStart.getTime() - 7 * 86400000);
    const weekEndDt = new Date(dayStart.getTime() + 7 * 86400000);

    const oppFields = await sf.readable('Opportunity', [
        'Id', 'Name', 'AccountId', 'Account.Name', 'StageName', 'Amount', 'Probability', 'CloseDate',
        'LastActivityDate', 'ForecastCategoryName', 'NextStep', 'CreatedDate'
    ]);
    const [openOpps, wonOpps, lostLast90, openTasks, events, doneTasks, stages, leads] = await Promise.all([
        sf.query(`
            SELECT ${oppFields}
            FROM Opportunity
            WHERE OwnerId = '${uid}' AND IsClosed = false
            ORDER BY CloseDate ASC LIMIT 2000`),
        sf.query(`
            SELECT Id, Name, AccountId, Account.Name, Amount, CloseDate
            FROM Opportunity
            WHERE OwnerId = '${uid}' AND IsWon = true AND CloseDate >= ${addDays(today, -365)}
            ORDER BY CloseDate DESC LIMIT 2000`),
        sf.count(`
            SELECT COUNT() FROM Opportunity
            WHERE OwnerId = '${uid}' AND IsClosed = true AND IsWon = false AND CloseDate >= ${addDays(today, -90)}`),
        sf.query(`
            SELECT Id, Subject, ActivityDate, Priority, Status, TaskSubtype, WhatId, What.Name, WhoId, Who.Name
            FROM Task
            WHERE OwnerId = '${uid}' AND IsClosed = false AND ActivityDate <= ${weekEnd}
            ORDER BY ActivityDate ASC LIMIT 500`),
        sf.query(`
            SELECT Id, Subject, StartDateTime, EndDateTime, ActivityDate, Location, IsAllDayEvent,
                   WhatId, What.Name, WhoId, Who.Name
            FROM Event
            WHERE OwnerId = '${uid}' AND StartDateTime >= ${soqlDt(sevenAgo)} AND StartDateTime < ${soqlDt(weekEndDt)}
            ORDER BY StartDateTime ASC LIMIT 500`),
        sf.query(`
            SELECT Id, TaskSubtype FROM Task
            WHERE OwnerId = '${uid}' AND IsClosed = true AND LastModifiedDate >= ${soqlDt(sevenAgo)}
            LIMIT 1000`),
        sf.query(`SELECT ApiName FROM OpportunityStage WHERE IsActive = true AND IsClosed = false ORDER BY SortOrder`),
        optional(async () =>
            sf.query(`SELECT ${await sf.readable('Lead', ['Id', 'Name', 'Company', 'Title', 'Status', 'Rating', 'LeadSource', 'CreatedDate'])}
                      FROM Lead WHERE OwnerId = '${uid}' AND IsConverted = false ORDER BY CreatedDate DESC LIMIT 200`)
        )
    ]);

    const rankedAccounts = rankAccounts(openOpps, wonOpps).slice(0, RULES.LIST_LIMIT);
    const ids = rankedAccounts.map((r) => `'${soqlId(r.id)}'`);
    const fields = await sf.readable('Account', ['Id', 'Name', 'Industry', 'AnnualRevenue', 'LastActivityDate', 'Rating']);
    const bySize = fields.includes('AnnualRevenue') ? 'AnnualRevenue DESC NULLS LAST' : 'LastActivityDate DESC NULLS LAST';
    const [dealAccounts, ownedAccounts] = await Promise.all([
        ids.length ? sf.query(`SELECT ${fields} FROM Account WHERE Id IN (${ids.join(',')})`) : Promise.resolve([]),
        sf.query(`SELECT ${fields} FROM Account WHERE OwnerId = '${uid}' ORDER BY ${bySize} LIMIT ${RULES.LIST_LIMIT}`)
    ]);
    const dealIds = new Set(dealAccounts.map((a) => a.Id));
    const accountIds = [...new Set([...dealAccounts, ...ownedAccounts].map((a) => `'${soqlId(a.Id)}'`))];
    const cases = accountIds.length
        ? await optional(async () =>
              sf.query(`SELECT ${await sf.readable('Case', ['Id', 'CaseNumber', 'Subject', 'Status', 'Priority', 'IsEscalated', 'AccountId', 'Account.Name', 'CreatedDate'])}
                        FROM Case WHERE IsClosed = false AND AccountId IN (${accountIds.join(',')}) ORDER BY CreatedDate DESC LIMIT 200`)
          )
        : [];

    return computeDashboard(
        {
            openOpps,
            wonOpps,
            lostLast90,
            openTasks,
            events,
            doneTasks,
            stageOrder: stages.map((s) => s.ApiName),
            rankedAccounts,
            accountRecords: [...dealAccounts, ...ownedAccounts.filter((a) => !dealIds.has(a.Id))],
            cases,
            leads
        },
        { today, now, rep: { id: rep.id, name: rep.name } }
    );
}

/** Leads and Cases are extras: if the user cannot read them, show the rest of the command center. */
async function optional(fn: () => Promise<SfRecord[]>): Promise<SfRecord[]> {
    try {
        return await fn();
    } catch {
        return [];
    }
}
