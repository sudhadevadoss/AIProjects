/**
 * Ready-made prompts that show up in Claude's prompt / slash-command menu.
 * Each one tells Claude which Claudeforce tools to call and how to present the result.
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

const user = (text: string) => ({ messages: [{ role: 'user' as const, content: { type: 'text' as const, text } }] });

const GROUNDING =
    'Ground everything in the tool results: name the specific deals, accounts, people and dates, and never invent records or numbers. ' +
    'Link records using the recordUrl pattern from the tool result. Format money compactly (e.g. $250K).';

export function registerPrompts(server: McpServer): void {
    server.registerPrompt(
        'daily_briefing',
        {
            title: 'Daily briefing',
            description: "Prioritized game plan for today from the rep's command center",
            argsSchema: { rep: z.string().optional().describe('Rep name/username – omit for yourself') }
        },
        ({ rep }) =>
            user(
                `Call get_command_center${rep ? ` with rep="${rep}"` : ''} and write my daily sales briefing with these sections:\n\n` +
                    "## Today's Focus – the 3 most important things to do today, in order, each with the reason.\n" +
                    '## Meetings & Must-Dos – today\'s meetings and overdue/due tasks, important ones first.\n' +
                    '## Deals to Push – up to 3 deals from likelyToClose and the specific next step that moves each forward.\n' +
                    '## Red Flags to Fix – the most important red flags with a concrete fix for each (max 4).\n' +
                    '## Wins & Momentum – green flags worth building on (1-3 bullets).\n' +
                    '## Week Ahead – notable meetings and deadlines in the next 7 days.\n\n' +
                    `Open with a one-line KPI snapshot. Keep it under 400 words. ${GROUNDING}`
            )
    );

    server.registerPrompt(
        'meeting_prep',
        {
            title: 'Meeting prep',
            description: 'One-page brief before a customer meeting',
            argsSchema: { account: z.string().describe('Account name or Id') }
        },
        ({ account }) =>
            user(
                `Call get_account_360 for "${account}" and prepare me for my meeting with them:\n` +
                    '- Account snapshot (what they do, size, relationship health, last touch)\n' +
                    '- Who is who (key contacts and their roles)\n' +
                    '- Open opportunities: stage, amount, close date, risks\n' +
                    '- What happened recently (activity history)\n' +
                    '- 3 goals for this meeting and 3 smart questions to ask\n' +
                    `- Suggested follow-up after the meeting\n\n${GROUNDING}`
            )
    );

    server.registerPrompt(
        'pipeline_review',
        {
            title: 'Pipeline review',
            description: "Manager-style review of a rep's pipeline, risks and forecast",
            argsSchema: { rep: z.string().optional().describe('Rep name/username – omit for yourself') }
        },
        ({ rep }) =>
            user(
                `Call get_command_center${rep ? ` with rep="${rep}"` : ''} and run a pipeline review like a sales manager would:\n` +
                    '- Forecast: open vs weighted pipeline, closing in 30 days, won this quarter, win rate\n' +
                    '- Commit check: which likely-to-close deals are solid and which are at risk, and why\n' +
                    '- Pipeline hygiene: past-due close dates, stalled deals, missing next steps\n' +
                    '- Coverage: stage distribution and top-account concentration\n' +
                    `- 5 coaching actions for this week\n\n${GROUNDING}`
            )
    );

    server.registerPrompt(
        'fix_red_flags',
        {
            title: 'Fix my red flags',
            description: 'Walk through red flags one by one and update Salesforce with your approval',
            argsSchema: {}
        },
        () =>
            user(
                'Call get_flags with type="red". Go through the flags one at a time, biggest dollar impact first. For each, explain the issue and propose a fix ' +
                    '(e.g. new close date or stage via update_opportunity, a follow-up via create_follow_up_task, or logging a missed touch via log_activity). ' +
                    `Ask me to confirm before making any change in Salesforce. ${GROUNDING}`
            )
    );
}
