/**
 * The Claudeforce MCP tools. Claude decides when to call them; each one makes
 * headless Salesforce REST calls and returns compact JSON for Claude to reason over.
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getConnection, resolveRep, type Connection, type Rep } from '../salesforce/auth.js';
import { soqlId, soqlString, type SfRecord } from '../salesforce/client.js';
import { buildDashboard } from '../dashboard/build.js';
import { localDateStr, type Dashboard } from '../dashboard/compute.js';

// ---------------------------------------------------------------- helpers

type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean };

const ok = (data: unknown): ToolResult => ({ content: [{ type: 'text', text: JSON.stringify(data) }] });
const fail = (e: unknown): ToolResult => ({
    isError: true,
    content: [{ type: 'text', text: e instanceof Error ? e.message : String(e) }]
});

/** Wrap a handler so Salesforce/auth errors come back to Claude as readable tool errors. */
function safe<A>(fn: (args: A) => Promise<unknown>) {
    return async (args: A): Promise<ToolResult> => {
        try {
            return ok(await fn(args));
        } catch (e) {
            return fail(e);
        }
    };
}

const CACHE_MS = 60_000;
const cache = new Map<string, { at: number; data: Dashboard }>();

async function dashboardFor(conn: Connection, rep: Rep, refresh = false): Promise<Dashboard> {
    const hit = cache.get(rep.id);
    if (!refresh && hit && Date.now() - hit.at < CACHE_MS) return hit.data;
    const data = await buildDashboard(conn.sf, rep);
    cache.set(rep.id, { at: Date.now(), data });
    return data;
}

const recordUrl = (conn: Connection) => `${conn.sf.instanceUrl}/{recordId}`;

const repArg = z
    .string()
    .optional()
    .describe('Whose data to show: omit (or "me") for the signed-in user, or a user Id, username/email, or name – e.g. for a manager reviewing a rep.');
const refreshArg = z.boolean().optional().describe('Bypass the 60-second cache and re-query Salesforce.');

const READ = { readOnlyHint: true, openWorldHint: true } as const;
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true } as const;

// ------------------------------------------------------------------ tools

export function registerTools(server: McpServer): void {
    server.registerTool(
        'whoami',
        {
            title: 'Who am I in Salesforce',
            description: 'Show the Salesforce org and user Claudeforce is connected as. Use to check the connection.',
            annotations: READ
        },
        safe(async () => {
            const conn = await getConnection();
            return { user: conn.me, instanceUrl: conn.sf.instanceUrl, apiVersion: conn.sf.apiVersion, today: localDateStr() };
        })
    );

    server.registerTool(
        'get_command_center',
        {
            title: 'Sales rep command center',
            description:
                "The rep's full day-in-the-life view in one call: KPIs (pipeline, won this quarter, win rate, meetings, overdue tasks, activity), " +
                'top 10 customer accounts, opportunities likely to close (with an explainable 0-100 score), today\'s agenda, the next 7 days of ' +
                'meetings and tasks (important ones marked), pipeline by stage, open customer cases on key accounts, open leads, and red/green flags. Start here for briefings and "what should I focus on" questions.',
            inputSchema: { rep: repArg, refresh: refreshArg },
            annotations: READ
        },
        safe(async ({ rep, refresh }: { rep?: string; refresh?: boolean }) => {
            const conn = await getConnection();
            const r = await resolveRep(conn, rep);
            return { ...(await dashboardFor(conn, r, refresh)), recordUrl: recordUrl(conn) };
        })
    );

    server.registerTool(
        'get_top_accounts',
        {
            title: 'Top 10 customer accounts',
            description:
                "The rep's top 10 accounts ranked by open pipeline + closed-won in the last 12 months, with industry, last activity and a health rating (Healthy / Watch / At Risk).",
            inputSchema: { rep: repArg, refresh: refreshArg },
            annotations: READ
        },
        safe(async ({ rep, refresh }: { rep?: string; refresh?: boolean }) => {
            const conn = await getConnection();
            const d = await dashboardFor(conn, await resolveRep(conn, rep), refresh);
            return { rep: d.rep, topAccounts: d.topAccounts, recordUrl: recordUrl(conn) };
        })
    );

    server.registerTool(
        'get_likely_to_close',
        {
            title: 'Opportunities likely to close',
            description:
                'Open opportunities closing within 90 days that score 50+ on likelihood to close. Score = stage probability, +10 Commit forecast, ' +
                '+10 activity in last 7 days / -15 none in 21+ days, -20 past close date / +5 closing within 30 days, +5 next step set. Each row lists its reasons.',
            inputSchema: { rep: repArg, refresh: refreshArg },
            annotations: READ
        },
        safe(async ({ rep, refresh }: { rep?: string; refresh?: boolean }) => {
            const conn = await getConnection();
            const d = await dashboardFor(conn, await resolveRep(conn, rep), refresh);
            return { rep: d.rep, likelyToClose: d.likelyToClose, recordUrl: recordUrl(conn) };
        })
    );

    server.registerTool(
        'get_agenda',
        {
            title: 'Agenda: today and upcoming',
            description:
                "Meetings (Events) and open tasks/calls/emails. 'today' includes overdue tasks; 'next7' covers the following 6 days. " +
                'Items tied to a top-10 account, a likely-to-close deal, high priority, or overdue are marked isImportant with the reason.',
            inputSchema: {
                rep: repArg,
                window: z.enum(['today', 'next7', 'both']).optional().describe('Default: both'),
                importantOnly: z.boolean().optional().describe('Only return items marked important'),
                refresh: refreshArg
            },
            annotations: READ
        },
        safe(async ({ rep, window = 'both', importantOnly, refresh }: { rep?: string; window?: 'today' | 'next7' | 'both'; importantOnly?: boolean; refresh?: boolean }) => {
            const conn = await getConnection();
            const d = await dashboardFor(conn, await resolveRep(conn, rep), refresh);
            const f = <T extends { isImportant: boolean }>(xs: T[]) => (importantOnly ? xs.filter((x) => x.isImportant) : xs);
            return {
                rep: d.rep,
                today: d.today,
                ...(window !== 'next7' ? { todayAgenda: f(d.todayAgenda) } : {}),
                ...(window !== 'today' ? { next7Days: f(d.next7Days) } : {}),
                recordUrl: recordUrl(conn)
            };
        })
    );

    server.registerTool(
        'get_flags',
        {
            title: 'Red and green flags',
            description:
                'Red flags: past-due deals, stalled deals (no activity 14+ days), low-probability deals closing within 30 days, overdue tasks, top accounts going cold (30+ days). ' +
                'Green flags: hot late-stage deals with recent activity, new opportunities (14 days), meetings booked with top accounts, recent closed-won (30 days).',
            inputSchema: {
                rep: repArg,
                type: z.enum(['red', 'green', 'both']).optional().describe('Default: both'),
                refresh: refreshArg
            },
            annotations: READ
        },
        safe(async ({ rep, type = 'both', refresh }: { rep?: string; type?: 'red' | 'green' | 'both'; refresh?: boolean }) => {
            const conn = await getConnection();
            const d = await dashboardFor(conn, await resolveRep(conn, rep), refresh);
            return {
                rep: d.rep,
                ...(type !== 'green' ? { redFlags: d.redFlags, redFlagTotal: d.redFlagTotal } : {}),
                ...(type !== 'red' ? { greenFlags: d.greenFlags, greenFlagTotal: d.greenFlagTotal } : {}),
                recordUrl: recordUrl(conn)
            };
        })
    );

    server.registerTool(
        'get_account_360',
        {
            title: 'Account 360',
            description:
                'Everything about one account for meeting prep: details, key contacts, open and recently closed opportunities, support cases, recent activity history and upcoming meetings/tasks.',
            inputSchema: { account: z.string().describe('Account Id, or (part of) the account name') },
            annotations: READ
        },
        safe(async ({ account }: { account: string }) => {
            const conn = await getConnection();
            const acct = await findAccount(conn, account);
            const id = soqlId(acct.Id);
            const today = localDateStr();
            const [contacts, opps, history, upcomingTasks, upcomingEvents, cases] = await Promise.all([
                conn.sf.query(`SELECT Id, Name, Title, Email, Phone, LastActivityDate FROM Contact WHERE AccountId = '${id}'
                               ORDER BY LastActivityDate DESC NULLS LAST LIMIT 15`),
                conn.sf.query(`SELECT Id, Name, StageName, Amount, Probability, CloseDate, NextStep, IsClosed, IsWon, Owner.Name,
                                      LastActivityDate FROM Opportunity WHERE AccountId = '${id}'
                               AND (IsClosed = false OR CloseDate = LAST_N_DAYS:365) ORDER BY IsClosed, CloseDate LIMIT 50`),
                conn.sf.query(`SELECT Id, (SELECT Id, Subject, ActivityDate, IsTask, Owner.Name, Who.Name, Description
                                           FROM ActivityHistories ORDER BY ActivityDate DESC, LastModifiedDate DESC LIMIT 15)
                               FROM Account WHERE Id = '${id}'`),
                conn.sf.query(`SELECT Id, Subject, ActivityDate, Priority, Status, Owner.Name, Who.Name FROM Task
                               WHERE AccountId = '${id}' AND IsClosed = false ORDER BY ActivityDate ASC NULLS LAST LIMIT 20`),
                conn.sf.query(`SELECT Id, Subject, StartDateTime, Location, Owner.Name, Who.Name FROM Event
                               WHERE AccountId = '${id}' AND ActivityDate >= ${today} ORDER BY StartDateTime ASC LIMIT 20`),
                conn.sf
                    .query(`SELECT Id, CaseNumber, Subject, Status, Priority, IsEscalated, IsClosed, CreatedDate, ClosedDate FROM Case
                            WHERE AccountId = '${id}' AND (IsClosed = false OR CreatedDate = LAST_N_DAYS:180)
                            ORDER BY IsClosed, CreatedDate DESC LIMIT 20`)
                    .catch(() => [])
            ]);
            return {
                account: acct,
                contacts,
                opportunities: opps,
                recentActivity: history[0]?.ActivityHistories ?? [],
                upcoming: { tasks: upcomingTasks, meetings: upcomingEvents },
                cases,
                recordUrl: recordUrl(conn)
            };
        })
    );

    server.registerTool(
        'soql_query',
        {
            title: 'Run a read-only SOQL query',
            description:
                'Run any SELECT query against Salesforce for questions the other tools do not cover (e.g. cases on an account, products on a deal). ' +
                'Read-only. Returns at most 200 rows; add LIMIT and filters to keep results focused.',
            inputSchema: { soql: z.string().describe('A SOQL SELECT statement') },
            annotations: READ
        },
        safe(async ({ soql }: { soql: string }) => {
            if (!/^\s*select\s/i.test(soql)) throw new Error('Only SELECT queries are allowed.');
            const conn = await getConnection();
            const rows = await conn.sf.query(soql, 200);
            return { totalReturned: Math.min(rows.length, 200), truncated: rows.length > 200, records: rows.slice(0, 200) };
        })
    );

    // ------------------------------------------------------------ writes

    server.registerTool(
        'log_activity',
        {
            title: 'Log a completed activity',
            description:
                'Log a completed call, email, meeting note or other activity in Salesforce (as a completed Task owned by the signed-in user). ' +
                'Confirm the details with the user before calling.',
            inputSchema: {
                relatedTo: z.string().describe('Id of the Account or Opportunity this activity is about'),
                subject: z.string().max(255),
                type: z.enum(['Call', 'Email', 'Meeting', 'Other']).default('Call'),
                notes: z.string().max(32000).optional(),
                contactId: z.string().optional().describe('Contact (or Lead) Id the activity was with'),
                date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('YYYY-MM-DD, default today')
            },
            annotations: WRITE
        },
        safe(async (a: { relatedTo: string; subject: string; type: 'Call' | 'Email' | 'Meeting' | 'Other'; notes?: string; contactId?: string; date?: string }) => {
            const conn = await getConnection();
            const fields: SfRecord = {
                Subject: a.subject,
                WhatId: soqlId(a.relatedTo),
                ActivityDate: a.date ?? localDateStr(),
                Status: 'Completed',
                OwnerId: conn.me.id,
                Description: a.notes,
                ...(a.type === 'Call' ? { TaskSubtype: 'Call' } : a.type === 'Email' ? { TaskSubtype: 'Email' } : {}),
                ...(a.contactId ? { WhoId: soqlId(a.contactId) } : {})
            };
            const id = await conn.sf.create('Task', fields);
            cache.clear();
            return { created: true, id, url: `${conn.sf.instanceUrl}/${id}` };
        })
    );

    server.registerTool(
        'create_follow_up_task',
        {
            title: 'Create a follow-up task',
            description: 'Create an open follow-up task for the signed-in user. Confirm the details with the user before calling.',
            inputSchema: {
                subject: z.string().max(255),
                dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('YYYY-MM-DD'),
                relatedTo: z.string().optional().describe('Account or Opportunity Id'),
                contactId: z.string().optional(),
                priority: z.enum(['High', 'Normal', 'Low']).default('Normal'),
                description: z.string().max(32000).optional()
            },
            annotations: WRITE
        },
        safe(async (a: { subject: string; dueDate: string; relatedTo?: string; contactId?: string; priority: string; description?: string }) => {
            const conn = await getConnection();
            const id = await conn.sf.create('Task', {
                Subject: a.subject,
                ActivityDate: a.dueDate,
                Priority: a.priority,
                Status: 'Not Started',
                OwnerId: conn.me.id,
                Description: a.description,
                ...(a.relatedTo ? { WhatId: soqlId(a.relatedTo) } : {}),
                ...(a.contactId ? { WhoId: soqlId(a.contactId) } : {})
            });
            cache.clear();
            return { created: true, id, url: `${conn.sf.instanceUrl}/${id}` };
        })
    );

    server.registerTool(
        'update_opportunity',
        {
            title: 'Update an opportunity',
            description:
                'Update stage, close date, amount, probability or next step on an opportunity – e.g. to fix a past-due red flag. ' +
                'Always show the user the current and new values and get confirmation before calling.',
            inputSchema: {
                opportunityId: z.string(),
                stageName: z.string().optional(),
                closeDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
                amount: z.number().nonnegative().optional(),
                probability: z.number().min(0).max(100).optional(),
                nextStep: z.string().max(255).optional()
            },
            annotations: { ...WRITE, destructiveHint: true, idempotentHint: true }
        },
        safe(async (a: { opportunityId: string; stageName?: string; closeDate?: string; amount?: number; probability?: number; nextStep?: string }) => {
            const fields: SfRecord = {};
            if (a.stageName !== undefined) fields.StageName = a.stageName;
            if (a.closeDate !== undefined) fields.CloseDate = a.closeDate;
            if (a.amount !== undefined) fields.Amount = a.amount;
            if (a.probability !== undefined) fields.Probability = a.probability;
            if (a.nextStep !== undefined) fields.NextStep = a.nextStep;
            if (!Object.keys(fields).length) throw new Error('Nothing to update – pass at least one field.');
            const conn = await getConnection();
            await conn.sf.update('Opportunity', a.opportunityId, fields);
            cache.clear();
            const [after] = await conn.sf.query(
                `SELECT Id, Name, StageName, CloseDate, Amount, Probability, NextStep FROM Opportunity WHERE Id = '${soqlId(a.opportunityId)}'`
            );
            return { updated: true, opportunity: after, url: `${conn.sf.instanceUrl}/${a.opportunityId}` };
        })
    );
}

async function findAccount(conn: Connection, q: string): Promise<SfRecord> {
    const fields = await conn.sf.readable('Account', ['Id', 'Name', 'Industry', 'Type', 'Rating', 'AnnualRevenue', 'NumberOfEmployees',
        'Website', 'Phone', 'BillingCity', 'BillingState', 'BillingCountry', 'Owner.Name', 'LastActivityDate', 'Description']);
    const order = fields.includes('AnnualRevenue') ? 'AnnualRevenue DESC NULLS LAST' : 'Name';
    const where = /^001[a-zA-Z0-9]{12}([a-zA-Z0-9]{3})?$/.test(q.trim())
        ? `Id = '${soqlId(q.trim())}'`
        : `Name LIKE '%${soqlString(q.trim()).replace(/[%_]/g, '\\$&')}%'`;
    const rows = await conn.sf.query(`SELECT ${fields} FROM Account WHERE ${where} ORDER BY ${order} LIMIT 6`);
    if (!rows.length) throw new Error(`No account matches "${q}".`);
    const exact = rows.find((r) => String(r.Name).toLowerCase() === q.trim().toLowerCase());
    if (rows.length > 1 && !exact) {
        throw new Error(`"${q}" matches several accounts: ${rows.map((r) => `${r.Name} (${r.Id})`).join(', ')}. Use the Id.`);
    }
    return exact ?? rows[0];
}
