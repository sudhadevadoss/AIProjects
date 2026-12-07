/**
 * The demo dataset for `npm run seed`, as pure data + record builders (no I/O, unit-tested).
 * Dates are offsets in days from "today", so the command center always looks alive:
 * every KPI, list and red/green flag category gets at least one example.
 */
import type { SfRecord } from '../src/salesforce/client.js';
import { addDays, localMidnight } from '../src/dashboard/compute.js';

/** Text in every demo record's Description, so people browsing the org can tell it is fake. */
export const DEMO_NOTE = 'Fictional demo record created by the Claudeforce seed script.';

export interface Stages {
    open: string[]; // open stages in sort order
    won: string;
    lost: string;
}

interface DemoAccount {
    key: string;
    name: string;
    industry: string;
    revenue: number;
    employees: number;
    city: string;
    state: string;
    rating: 'Hot' | 'Warm' | 'Cold';
    contacts: [first: string, last: string, title: string][];
}

interface DemoOpp {
    key: string;
    account: string;
    name: string;
    /** 0..1 position in the open-stage list, or 'won' / 'lost' */
    stage: number | 'won' | 'lost';
    probability?: number;
    amount: number;
    closeIn: number; // days from today (negative = past)
    nextStep?: string;
    commit?: boolean;
    /** days ago of the last completed call/email on the deal (omit = never touched) */
    lastTouch?: number;
}

interface DemoActivity {
    kind: 'Meeting' | 'Call' | 'Email' | 'Task';
    subject: string;
    day: number; // offset from today
    hour?: number; // meetings: local start hour
    done?: boolean; // tasks: completed?
    priority?: 'High' | 'Normal' | 'Low';
    what?: string; // account or opp key
    who?: string; // contact key: "<accountKey>.<index>"
    location?: string;
}

export const ACCOUNTS: DemoAccount[] = [
    { key: 'kestrel', name: 'Kestrel Aerospace', industry: 'Manufacturing', revenue: 820e6, employees: 4200, city: 'Seattle', state: 'WA', rating: 'Hot',
      contacts: [['Dana', 'Whitfield', 'VP Operations'], ['Marcus', 'Lee', 'Director of Procurement']] },
    { key: 'bluepeak', name: 'Bluepeak Analytics', industry: 'Technology', revenue: 310e6, employees: 1100, city: 'Austin', state: 'TX', rating: 'Warm',
      contacts: [['Priya', 'Natarajan', 'CFO'], ['Owen', 'Brady', 'Head of Data']] },
    { key: 'cobalt', name: 'Cobalt Ridge Energy', industry: 'Energy', revenue: 1.2e9, employees: 6800, city: 'Denver', state: 'CO', rating: 'Warm',
      contacts: [['Elena', 'Vasquez', 'SVP Grid Operations'], ['Tom', 'Hargrove', 'IT Director']] },
    { key: 'driftwood', name: 'Driftwood Health', industry: 'Healthcare', revenue: 540e6, employees: 3900, city: 'Portland', state: 'OR', rating: 'Hot',
      contacts: [['Grace', 'Okafor', 'Chief Digital Officer'], ['Ben', 'Sato', 'Patient Experience Lead']] },
    { key: 'harborline', name: 'Harborline Marine', industry: 'Transportation', revenue: 230e6, employees: 900, city: 'Long Beach', state: 'CA', rating: 'Cold',
      contacts: [['Rafael', 'Ortiz', 'COO'], ['Mia', 'Larsen', 'Logistics Manager']] },
    { key: 'granite', name: 'Granite Bay Foods', industry: 'Food & Beverage', revenue: 670e6, employees: 5100, city: 'Sacramento', state: 'CA', rating: 'Warm',
      contacts: [['Hannah', 'Cole', 'VP Supply Chain'], ['Victor', 'Nguyen', 'Procurement Analyst']] },
    { key: 'ironleaf', name: 'Ironleaf Manufacturing', industry: 'Machinery', revenue: 450e6, employees: 2600, city: 'Milwaukee', state: 'WI', rating: 'Warm',
      contacts: [['Samuel', 'Brandt', 'Plant Director'], ['Aisha', 'Khan', 'VP Engineering']] },
    { key: 'juniper', name: 'Juniper Labs', industry: 'Biotechnology', revenue: 150e6, employees: 480, city: 'San Diego', state: 'CA', rating: 'Cold',
      contacts: [['Leo', 'Fischer', 'Lab Operations Manager']] },
    { key: 'elmstone', name: 'Elmstone Retail', industry: 'Retail', revenue: 980e6, employees: 12000, city: 'Columbus', state: 'OH', rating: 'Warm',
      contacts: [['Nora', 'Pham', 'VP Store Operations'], ['Chris', 'Doyle', 'BI Manager']] },
    { key: 'fernhill', name: 'Fernhill Logistics', industry: 'Transportation', revenue: 360e6, employees: 1700, city: 'Memphis', state: 'TN', rating: 'Hot',
      contacts: [['Isabel', 'Moreno', 'Director of Fleet'], ['Jack', 'Turner', 'Finance Manager']] },
    { key: 'lumen', name: 'Lumen Grove Media', industry: 'Media', revenue: 95e6, employees: 350, city: 'Brooklyn', state: 'NY', rating: 'Warm',
      contacts: [['Zoe', 'Adams', 'Head of Audience']] },
    { key: 'aster', name: 'Aster Freight', industry: 'Shipping', revenue: 60e6, employees: 210, city: 'Savannah', state: 'GA', rating: 'Cold',
      contacts: [['Paul', 'Reyes', 'Owner']] }
];

export const OPPORTUNITIES: DemoOpp[] = [
    // Likely to close / hot deals
    { key: 'o_kestrel', account: 'kestrel', name: 'Kestrel – Fleet Telemetry Platform', stage: 0.9, probability: 90, amount: 420000, closeIn: 12,
      nextStep: 'Final redlines with legal on Thursday', commit: true, lastTouch: 2 },
    { key: 'o_bluepeak', account: 'bluepeak', name: 'Bluepeak – Data Platform Renewal', stage: 0.75, probability: 75, amount: 260000, closeIn: 25,
      nextStep: 'Pricing approval from CFO', lastTouch: 5 },
    { key: 'o_ironleaf', account: 'ironleaf', name: 'Ironleaf – Predictive Maintenance', stage: 0.65, probability: 70, amount: 230000, closeIn: 33,
      nextStep: 'Exec sponsor call', lastTouch: 6 },
    { key: 'o_fernhill', account: 'fernhill', name: 'Fernhill – Route Optimization', stage: 0.55, probability: 60, amount: 150000, closeIn: 28,
      nextStep: 'Send ROI model', lastTouch: 4 },
    // Red-flag material
    { key: 'o_cobalt', account: 'cobalt', name: 'Cobalt Ridge – Grid Analytics Suite', stage: 0.55, probability: 60, amount: 510000, closeIn: -9,
      lastTouch: 20 }, // past due
    { key: 'o_driftwood', account: 'driftwood', name: 'Driftwood – Patient Engagement Rollout', stage: 0.45, probability: 50, amount: 300000, closeIn: 40,
      lastTouch: 25 }, // stalled
    { key: 'o_harborline', account: 'harborline', name: 'Harborline – Port Logistics Pilot', stage: 0.55, probability: 60, amount: 380000, closeIn: 55,
      lastTouch: 41 }, // stalled + key account going cold
    { key: 'o_granite', account: 'granite', name: 'Granite Bay – Supply Chain Visibility', stage: 0, probability: 10, amount: 140000, closeIn: 15,
      lastTouch: 3 }, // low confidence, closing soon
    { key: 'o_juniper', account: 'juniper', name: 'Juniper Labs – LIMS Integration', stage: 0.15, probability: 20, amount: 85000, closeIn: 70 }, // never touched
    { key: 'o_elmstone', account: 'elmstone', name: 'Elmstone – Store Ops Analytics', stage: 0.35, probability: 40, amount: 190000, closeIn: 50,
      nextStep: 'Discovery workshop', lastTouch: 9 },
    // Closed – win rate, won this quarter, recent wins
    { key: 'w_kestrel', account: 'kestrel', name: 'Kestrel – Pilot Expansion', stage: 'won', amount: 120000, closeIn: -10 },
    { key: 'w_bluepeak', account: 'bluepeak', name: 'Bluepeak – Analyst Seats Add-on', stage: 'won', amount: 90000, closeIn: -45 },
    { key: 'w_juniper', account: 'juniper', name: 'Juniper Labs – Starter Package', stage: 'won', amount: 60000, closeIn: -60 },
    { key: 'w_lumen', account: 'lumen', name: 'Lumen Grove – Audience Insights', stage: 'won', amount: 45000, closeIn: -20 },
    { key: 'l_granite', account: 'granite', name: 'Granite Bay – Warehouse Sensors', stage: 'lost', amount: 75000, closeIn: -30 },
    { key: 'l_elmstone', account: 'elmstone', name: 'Elmstone – Loyalty Analytics', stage: 'lost', amount: 110000, closeIn: -70 }
];

export const ACTIVITIES: DemoActivity[] = [
    // Meetings: today, next 7 days, and last week (KPI "meetings held")
    { kind: 'Meeting', subject: 'Kestrel – contract review', day: 0, hour: 9.5, what: 'o_kestrel', who: 'kestrel.0', location: 'Zoom' },
    { kind: 'Meeting', subject: 'Driftwood Health – quarterly business review', day: 0, hour: 14, what: 'driftwood', who: 'driftwood.0', location: 'Driftwood HQ, Portland' },
    { kind: 'Meeting', subject: 'Bluepeak – pricing walkthrough', day: 2, hour: 10, what: 'o_bluepeak', who: 'bluepeak.0', location: 'Teams' },
    { kind: 'Meeting', subject: 'Ironleaf – exec sponsor call', day: 3, hour: 15, what: 'o_ironleaf', who: 'ironleaf.1', location: 'Zoom' },
    { kind: 'Meeting', subject: 'Elmstone – discovery workshop', day: 5, hour: 11, what: 'o_elmstone', who: 'elmstone.0', location: 'Elmstone HQ, Columbus' },
    { kind: 'Meeting', subject: 'Fernhill – solution demo', day: -3, hour: 13, what: 'o_fernhill', who: 'fernhill.0', location: 'Zoom' },
    // Open tasks: overdue, due today, upcoming
    { kind: 'Task', subject: 'Send revised proposal to Cobalt Ridge', day: -3, priority: 'High', what: 'o_cobalt', who: 'cobalt.0' },
    { kind: 'Call', subject: 'Follow up with Juniper Labs champion', day: -1, what: 'o_juniper', who: 'juniper.0' },
    { kind: 'Email', subject: 'Send MSA redlines to Kestrel legal', day: 0, priority: 'High', what: 'o_kestrel', who: 'kestrel.1' },
    { kind: 'Call', subject: 'Check in with Fernhill on ROI model', day: 0, what: 'o_fernhill', who: 'fernhill.1' },
    { kind: 'Call', subject: 'Re-engage Harborline sponsor', day: 1, what: 'o_harborline', who: 'harborline.0' },
    { kind: 'Email', subject: 'Share case study with Granite Bay', day: 4, what: 'o_granite', who: 'granite.0' },
    { kind: 'Task', subject: 'Prep Q1 territory plan', day: 6, priority: 'Low' },
    // Completed account-level touches
    { kind: 'Call', subject: 'Intro call with Aster Freight', day: -12, done: true, what: 'aster', who: 'aster.0' },
    { kind: 'Email', subject: 'Sent renewal reminder to Lumen Grove', day: -6, done: true, what: 'lumen', who: 'lumen.0' }
];

export const LEADS: { first: string; last: string; title: string; company: string; industry: string; rating: 'Hot' | 'Warm' | 'Cold';
    status: 'new' | 'working'; source: string; city: string; state: string; employees: number }[] = [
    { first: 'Olivia', last: 'Grant', title: 'VP Operations', company: 'Tidewater Shipping Co.', industry: 'Shipping', rating: 'Hot', status: 'working', source: 'Web', city: 'Norfolk', state: 'VA', employees: 1400 },
    { first: 'Ethan', last: 'Mercer', title: 'CTO', company: 'Brightwave Clinics', industry: 'Healthcare', rating: 'Hot', status: 'new', source: 'Partner Referral', city: 'Boise', state: 'ID', employees: 800 },
    { first: 'Sofia', last: 'Lindqvist', title: 'Head of Analytics', company: 'Northstar Grocers', industry: 'Retail', rating: 'Warm', status: 'working', source: 'Trade Show', city: 'Minneapolis', state: 'MN', employees: 6200 },
    { first: 'Daniel', last: 'Abara', title: 'Director of IT', company: 'Redwood Utilities', industry: 'Utilities', rating: 'Warm', status: 'new', source: 'Web', city: 'Eureka', state: 'CA', employees: 2100 },
    { first: 'Lucy', last: 'Tran', title: 'Operations Manager', company: 'Canyon Freightways', industry: 'Transportation', rating: 'Warm', status: 'new', source: 'Phone Inquiry', city: 'Phoenix', state: 'AZ', employees: 650 },
    { first: 'Henry', last: 'Walsh', title: 'Plant Manager', company: 'Summit Alloys', industry: 'Manufacturing', rating: 'Cold', status: 'working', source: 'Purchased List', city: 'Pittsburgh', state: 'PA', employees: 1900 },
    { first: 'Maya', last: 'Iverson', title: 'Founder', company: 'Pebble Creek Media', industry: 'Media', rating: 'Cold', status: 'new', source: 'Web', city: 'Asheville', state: 'NC', employees: 40 },
    { first: 'Noah', last: 'Castillo', title: 'Procurement Lead', company: 'Vantage Biologics', industry: 'Biotechnology', rating: 'Warm', status: 'working', source: 'Employee Referral', city: 'Cambridge', state: 'MA', employees: 300 }
];

export const CASES: { account: string; contact: string; subject: string; priority: 'High' | 'Medium' | 'Low'; status: 'New' | 'Working' | 'Escalated';
    escalated?: boolean; origin: string; type: string }[] = [
    { account: 'kestrel', contact: 'kestrel.0', subject: 'Telemetry gateway dropping packets', priority: 'High', status: 'Escalated', escalated: true, origin: 'Phone', type: 'Problem' },
    { account: 'harborline', contact: 'harborline.1', subject: 'Pilot data feed delayed by 6 hours', priority: 'High', status: 'Working', origin: 'Email', type: 'Problem' },
    { account: 'cobalt', contact: 'cobalt.1', subject: 'Dashboard export fails for large date ranges', priority: 'Medium', status: 'Working', origin: 'Web', type: 'Problem' },
    { account: 'bluepeak', contact: 'bluepeak.1', subject: 'Question about SSO setup for new analysts', priority: 'Low', status: 'New', origin: 'Email', type: 'Question' },
    { account: 'elmstone', contact: 'elmstone.1', subject: 'Request: add store region to reports', priority: 'Medium', status: 'New', origin: 'Web', type: 'Feature Request' },
    { account: 'driftwood', contact: 'driftwood.1', subject: 'Reminder emails sent twice', priority: 'Medium', status: 'Working', origin: 'Phone', type: 'Problem' }
];

// ------------------------------------------------------------ builders

type Ids = Map<string, string>;
const need = (ids: Ids, key: string): string => {
    const id = ids.get(key);
    if (!id) throw new Error(`Seed plan references unknown key "${key}"`);
    return id;
};

const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, '');

export function accountRecords(ownerId: string): { key: string; record: SfRecord }[] {
    return ACCOUNTS.map((a) => ({
        key: a.key,
        record: {
            attributes: { type: 'Account' },
            Name: a.name,
            Industry: a.industry,
            AnnualRevenue: a.revenue,
            NumberOfEmployees: a.employees,
            BillingCity: a.city,
            BillingState: a.state,
            BillingCountry: 'USA',
            Rating: a.rating,
            Website: `https://www.${slug(a.name)}.example.com`,
            Description: DEMO_NOTE,
            OwnerId: ownerId
        }
    }));
}

export function contactRecords(ids: Ids, ownerId: string): { key: string; record: SfRecord }[] {
    return ACCOUNTS.flatMap((a) =>
        a.contacts.map(([first, last, title], i) => ({
            key: `${a.key}.${i}`,
            record: {
                attributes: { type: 'Contact' },
                FirstName: first,
                LastName: last,
                Title: title,
                Email: `${slug(first)}.${slug(last)}@${slug(a.name)}.example.com`,
                AccountId: need(ids, a.key),
                OwnerId: ownerId
            }
        }))
    );
}

export function opportunityRecords(ids: Ids, ownerId: string, today: string, stages: Stages): { key: string; record: SfRecord }[] {
    if (!stages.open.length) throw new Error('The org has no active open opportunity stages.');
    return OPPORTUNITIES.map((o) => {
        const stageName =
            o.stage === 'won' ? stages.won
            : o.stage === 'lost' ? stages.lost
            : stages.open[Math.round(o.stage * (stages.open.length - 1))];
        return {
            key: o.key,
            record: {
                attributes: { type: 'Opportunity' },
                Name: o.name,
                AccountId: need(ids, o.account),
                StageName: stageName,
                CloseDate: addDays(today, o.closeIn),
                Amount: o.amount,
                ...(o.probability !== undefined ? { Probability: o.probability } : {}),
                ...(o.nextStep ? { NextStep: o.nextStep } : {}),
                ...(o.commit ? { ForecastCategoryName: 'Commit' } : {}),
                OwnerId: ownerId
            }
        };
    });
}

/** Local wall-clock time on a date offset from today, as an ISO datetime. */
function at(today: string, day: number, hour: number): string {
    const d = localMidnight(addDays(today, day));
    d.setMinutes(Math.round(hour * 60));
    return d.toISOString();
}

/** All Tasks and Events: the explicit agenda plus a completed touch for every opp with lastTouch. */
export function activityRecords(ids: Ids, ownerId: string, today: string): SfRecord[] {
    const touches: DemoActivity[] = OPPORTUNITIES.filter((o) => o.lastTouch !== undefined).map((o, i) => ({
        kind: i % 2 ? 'Email' : 'Call',
        subject: i % 2 ? `Email follow-up: ${o.name}` : `Status call: ${o.name}`,
        day: -o.lastTouch!,
        done: true,
        what: o.key,
        who: `${o.account}.0`
    }));
    return [...ACTIVITIES, ...touches].map((a) => {
        const rel = {
            ...(a.what ? { WhatId: need(ids, a.what) } : {}),
            ...(a.who ? { WhoId: need(ids, a.who) } : {}),
            OwnerId: ownerId
        };
        if (a.kind === 'Meeting') {
            const hour = a.hour ?? 10;
            return {
                attributes: { type: 'Event' },
                Subject: a.subject,
                StartDateTime: at(today, a.day, hour),
                EndDateTime: at(today, a.day, hour + 1),
                Location: a.location,
                ...rel
            };
        }
        return {
            attributes: { type: 'Task' },
            Subject: a.subject,
            ActivityDate: addDays(today, a.day),
            Status: a.done ? 'Completed' : 'Not Started',
            Priority: a.priority ?? 'Normal',
            TaskSubtype: a.kind === 'Call' ? 'Call' : a.kind === 'Email' ? 'Email' : 'Task',
            ...rel
        };
    });
}

export function leadRecords(ownerId: string): SfRecord[] {
    return LEADS.map((l) => ({
        attributes: { type: 'Lead' },
        FirstName: l.first,
        LastName: l.last,
        Title: l.title,
        Company: l.company,
        Industry: l.industry,
        Rating: l.rating,
        // Standard values; the seed script falls back to the org default if they do not exist.
        Status: l.status === 'new' ? 'Open - Not Contacted' : 'Working - Contacted',
        LeadSource: l.source,
        City: l.city,
        State: l.state,
        Country: 'USA',
        NumberOfEmployees: l.employees,
        Email: `${slug(l.first)}.${slug(l.last)}@${slug(l.company)}.example.com`,
        OwnerId: ownerId
    }));
}

export function caseRecords(ids: Ids, ownerId: string): SfRecord[] {
    return CASES.map((c) => ({
        attributes: { type: 'Case' },
        Subject: c.subject,
        AccountId: need(ids, c.account),
        ContactId: need(ids, c.contact),
        Priority: c.priority,
        Status: c.status,
        IsEscalated: !!c.escalated,
        Origin: c.origin,
        Type: c.type,
        Description: DEMO_NOTE,
        OwnerId: ownerId
    }));
}
