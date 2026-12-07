/**
 * Load fictional demo data into a Developer / sandbox / trial org so the command center has
 * something to show. Records (Accounts, Contacts, Opportunities, Tasks,
 * Events, Cases, Leads) are owned by the signed-in user; --reset finds them by their fictional names.
 *
 *   npm run seed                 # seed the org behind SF_ORG_ALIAS (default: claudeforce)
 *   npm run seed -- --reset      # delete earlier demo data first (cascade via the demo accounts)
 *   npm run seed -- --reset-only # only delete demo data
 *   npm run seed -- --org other  # use another Salesforce CLI alias
 *   npm run seed -- --yes        # skip the confirmation prompt
 *
 * Refuses production orgs.
 */
import { config } from 'dotenv';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { getConnection } from '../src/salesforce/auth.js';
import { soqlString, type SfRecord } from '../src/salesforce/client.js';
import { localDateStr } from '../src/dashboard/compute.js';
import { ACCOUNTS, LEADS, accountRecords, activityRecords, caseRecords, contactRecords, leadRecords, opportunityRecords, type Stages } from './seed-plan.js';

const inList = (xs: string[]) => xs.map((x) => `'${soqlString(x)}'`).join(',');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
config({ path: path.join(root, '.env'), quiet: true });

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const orgIdx = args.indexOf('--org');
if (orgIdx >= 0 && args[orgIdx + 1]) process.env.SF_ORG_ALIAS = args[orgIdx + 1];

async function main() {
    const conn = await getConnection();
    const { sf, me } = conn;
    const [org] = await sf.query('SELECT Name, IsSandbox, OrganizationType, TrialExpirationDate FROM Organization');
    const safe = org.IsSandbox || /developer/i.test(org.OrganizationType) || !!org.TrialExpirationDate;
    console.log(`Org:  ${org.Name} (${org.OrganizationType}${org.IsSandbox ? ', sandbox' : ''})  ${sf.instanceUrl}`);
    console.log(`User: ${me.name} <${me.username}>`);
    if (!safe) throw new Error('This looks like a production org – the seed script only runs against Developer, trial or sandbox orgs.');

    const resetOnly = flag('reset-only');
    if (!flag('yes')) {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        const what = resetOnly ? 'Delete the Claudeforce demo data' : `${flag('reset') ? 'Reset and load' : 'Load'} Claudeforce demo data`;
        const answer = await rl.question(`${what} in this org? [y/N] `);
        rl.close();
        if (!/^y(es)?$/i.test(answer.trim())) return console.log('Cancelled.');
    }

    const demoAccounts = `SELECT Id FROM Account WHERE OwnerId = '${me.id}' AND Name IN (${inList(ACCOUNTS.map((a) => a.name))})`;
    const demoLeads = `SELECT Id FROM Lead WHERE OwnerId = '${me.id}' AND IsConverted = false AND Company IN (${inList(LEADS.map((l) => l.company))})`;
    if (flag('reset') || resetOnly) {
        const old = await sf.query(demoAccounts);
        const oldLeads = await sf.query(demoLeads).catch(() => []);
        await sf.deleteMany([...old, ...oldLeads].map((a) => a.Id));
        console.log(`Deleted ${old.length} demo account(s) (with their contacts, opportunities, cases and activities) and ${oldLeads.length} lead(s).`);
        if (resetOnly) return;
    } else {
        const n = (await sf.query(demoAccounts)).length;
        if (n) throw new Error(`Demo data already exists (${n} accounts). Re-run with --reset to replace it.`);
    }

    const stageRows = await sf.query('SELECT ApiName, IsClosed, IsWon FROM OpportunityStage WHERE IsActive = true ORDER BY SortOrder');
    const stages: Stages = {
        open: stageRows.filter((s) => !s.IsClosed).map((s) => s.ApiName),
        won: stageRows.find((s) => s.IsWon)?.ApiName ?? 'Closed Won',
        lost: stageRows.find((s) => s.IsClosed && !s.IsWon)?.ApiName ?? 'Closed Lost'
    };

    const today = localDateStr();
    const ids = new Map<string, string>();
    // Orgs differ: drop fields the user cannot set and picklist values the org does not have.
    const fit = async (rec: SfRecord): Promise<SfRecord> => {
        const type = rec.attributes.type as string;
        const meta = await sf.fieldsOf(type);
        const out = await sf.createableOnly(type, rec);
        for (const [k, v] of Object.entries(out)) {
            const f = meta.get(k);
            if (f?.type === 'picklist' && typeof v === 'string' && !f.picklistValues.some((p: SfRecord) => p.active && p.value === v)) {
                const fallback = f.picklistValues.find((p: SfRecord) => p.active && p.defaultValue)?.value;
                if (fallback) out[k] = fallback;
                else delete out[k];
            }
        }
        return out;
    };
    const fitAll = (rows: SfRecord[]) => Promise.all(rows.map(fit));
    const insert = async (label: string, rows: { key: string; record: SfRecord }[]) => {
        const created = await sf.createMany(await fitAll(rows.map((r) => r.record)));
        rows.forEach((r, i) => ids.set(r.key, created[i]));
        console.log(`Created ${created.length} ${label}`);
    };
    await insert('accounts', accountRecords(me.id));
    await insert('contacts', contactRecords(ids, me.id));
    await insert('opportunities', opportunityRecords(ids, me.id, today, stages));
    const acts = activityRecords(ids, me.id, today);
    await sf.createMany(await fitAll(acts));
    console.log(`Created ${acts.length} tasks and events`);
    for (const [label, rows] of [['cases', caseRecords(ids, me.id)], ['leads', leadRecords(me.id)]] as const) {
        try {
            await sf.createMany(await fitAll(rows));
            console.log(`Created ${rows.length} ${label}`);
        } catch (e) {
            console.warn(`Skipped ${label}: ${e instanceof Error ? e.message : e}`);
        }
    }
    console.log('\nDone. Ask Claude: "Give me my daily briefing" (or use the daily_briefing prompt).');
}

main().catch((e) => {
    console.error(`Seed failed: ${e instanceof Error ? e.message : e}`);
    process.exit(1);
});
